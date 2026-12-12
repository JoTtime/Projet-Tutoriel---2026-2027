package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.AuthException;
import cm.saintjean.deliberation.identity.entity.JetonReinitialisation;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.JetonReinitialisationRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Forgot password?" (A1).
 * <ol>
 *   <li>{@link #request}: the person gives an e-mail address. Whatever the address, the caller gets the same
 *       answer (no account enumeration). If it belongs to an active account, a random single-use token is
 *       e-mailed as a link to the web application. Only the token's SHA-256 hash is stored.</li>
 *   <li>{@link #confirm}: the person sends the token and a new password. The token is checked (known, not
 *       expired), the password policy is applied, the password is replaced, every session opened before is
 *       revoked, a failed-attempt lock is lifted and all the tokens of the account are deleted.</li>
 * </ol>
 * One token per account at a time; a new request within the cooldown is ignored (no e-mail flooding).
 */
@Service
public class PasswordResetService {

    private static final Logger LOG = LoggerFactory.getLogger(PasswordResetService.class);
    private static final String ENTITY = "Utilisateur";
    /** audit_log.action is VARCHAR(20): keep the codes short (a longer one makes the whole request fail with 409). */
    static final String ACTION_REQUEST = "RESET_REQUEST";
    static final String ACTION_DONE = "PASSWORD_RESET";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UtilisateurRepository users;
    private final JetonReinitialisationRepository tokens;
    private final PasswordEncoder passwordEncoder;
    private final CredentialMailService mail;
    private final AuditService audit;
    private final Duration ttl;
    private final Duration cooldown;
    private final String webUrl;

    public PasswordResetService(UtilisateurRepository users, JetonReinitialisationRepository tokens,
                                PasswordEncoder passwordEncoder, CredentialMailService mail, AuditService audit,
                                @Value("${app.password-reset.ttl-minutes:30}") long ttlMinutes,
                                @Value("${app.password-reset.cooldown-seconds:60}") long cooldownSeconds,
                                @Value("${app.web-url:http://localhost:4200}") String webUrl) {
        this.users = users;
        this.tokens = tokens;
        this.passwordEncoder = passwordEncoder;
        this.mail = mail;
        this.audit = audit;
        this.ttl = Duration.ofMinutes(ttlMinutes);
        this.cooldown = Duration.ofSeconds(cooldownSeconds);
        this.webUrl = webUrl.replaceAll("/+$", "");
    }

    /** Sends a reset link when the address belongs to an active account. Never says whether it does. */
    @Transactional
    public void request(String email) {
        Instant now = Instant.now();
        tokens.deleteExpiredBefore(now.minus(Duration.ofDays(1)));   // housekeeping, no scheduler needed

        String address = email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
        Utilisateur user = address.isEmpty() ? null : users.findByEmailIgnoreCase(address).orElse(null);
        if (user == null || !user.isActif()) {
            // The caller is told nothing (no enumeration); the server log is the place to see why no e-mail left.
            LOG.warn("Password reset requested for {}: no ACTIVE account has this e-mail address, nothing sent",
                CredentialMailService.mask(address));
            return;
        }
        boolean tooSoon = tokens.findFirstByUtilisateurIdOrderByCreeLeDesc(user.getId())
            .map(last -> last.getCreeLe().plus(cooldown).isAfter(now))
            .orElse(false);
        if (tooSoon) {
            LOG.info("Password reset for {} ignored: a link was already sent less than {} s ago",
                CredentialMailService.mask(address), cooldown.toSeconds());
            return;
        }

        tokens.deleteAllOfUser(user.getId());   // only the newest link works
        String token = newToken();
        tokens.save(new JetonReinitialisation(user, sha256(token), now, now.plus(ttl)));
        mail.sendPasswordReset(user, webUrl + "/reset-password?token=" + token, ttl.toMinutes());
        audit.logAs(user.getId(), ENTITY, user.getId(), ACTION_REQUEST, null, null, null);
    }

    /** Sets the new password. Fails with 400 INVALID_RESET_TOKEN for an unknown, used or expired token. */
    @Transactional
    public void confirm(String token, String newPassword) {
        Instant now = Instant.now();
        JetonReinitialisation stored = tokens.findByJetonHash(sha256(token.trim())).orElseThrow(PasswordResetService::invalid);
        Utilisateur user = stored.getUtilisateur();
        if (!stored.isUsable(now) || !user.isActif()) {
            throw invalid();
        }
        PasswordPolicy.check(newPassword);   // refused: the token stays valid, the person can try another password

        user.setMotDePasse(passwordEncoder.encode(newPassword));
        user.setDoitChangerMdp(false);
        user.setTentativesEchouees(0);
        user.setVerrouilleJusqua(null);
        user.invalidateTokens();             // every session opened before is closed
        users.save(user);
        tokens.deleteAllOfUser(user.getId()); // single use

        audit.logAs(user.getId(), ENTITY, user.getId(), ACTION_DONE, null, null, "Password reset with an e-mailed link");
    }

    private static AuthException invalid() {
        return new AuthException(HttpStatus.BAD_REQUEST, "This reset link is invalid, already used or has expired",
            AuthException.INVALID_RESET_TOKEN);
    }

    /** 256 random bits, URL-safe. */
    private static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
