package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Records login successes and failures. It is a separate bean on purpose: AuthService throws an
 * exception after a failed login, and these updates must still be committed.
 */
@Service
public class LoginAttemptService {

    private static final String ENTITY = "Utilisateur";

    private final UtilisateurRepository users;
    private final AuditService audit;
    private final int maxFailedAttempts;
    private final long lockMinutes;

    public LoginAttemptService(UtilisateurRepository users, AuditService audit,
                               @Value("${app.security.max-failed-attempts:5}") int maxFailedAttempts,
                               @Value("${app.security.lock-minutes:15}") long lockMinutes) {
        this.users = users;
        this.audit = audit;
        this.maxFailedAttempts = maxFailedAttempts;
        this.lockMinutes = lockMinutes;
    }

    @Transactional
    public void recordFailure(Long userId) {
        Utilisateur user = users.findById(userId).orElse(null);
        if (user == null) {
            return;
        }
        int attempts = user.getTentativesEchouees() + 1;
        boolean locked = attempts >= maxFailedAttempts;
        if (locked) {
            user.setVerrouilleJusqua(Instant.now().plus(Duration.ofMinutes(lockMinutes)));
            user.setTentativesEchouees(0);
        } else {
            user.setTentativesEchouees(attempts);
        }
        users.save(user);
        audit.logAs(userId, ENTITY, userId, locked ? "ACCOUNT_LOCKED" : "LOGIN_FAILED",
            null, Map.of("tentatives", attempts), locked ? "Locked for " + lockMinutes + " minutes" : null);
    }

    @Transactional
    public void recordUnknownLogin(String login) {
        String shown = login.length() > 60 ? login.substring(0, 60) : login;
        audit.logAs(null, ENTITY, null, "LOGIN_FAILED", null, Map.of("login", shown), "Unknown login");
    }

    @Transactional
    public void recordDisabledAttempt(Long userId) {
        audit.logAs(userId, ENTITY, userId, "LOGIN_DISABLED", null, null, "Login attempt on a disabled account");
    }

    /** Correct credentials, but the account must use the other client (A1). No counter changes. */
    @Transactional
    public void recordWrongClient(Long userId, ClientType client) {
        audit.logAs(userId, ENTITY, userId, "LOGIN_WRONG_CLIENT", null, Map.of("client", client.name()),
            "Sign-in refused: the roles of the account do not use this client");
    }

    /** Correct credentials, but the account is signed in on another device (V12). No counter changes. */
    @Transactional
    public void recordOtherDevice(Long userId, ClientType client) {
        audit.logAs(userId, ENTITY, userId, "LOGIN_OTHER_DEVICE", null, Map.of("client", client.name()),
            "Sign-in refused: the account is signed in on another device");
    }

    @Transactional
    public void recordSuccess(Long userId) {
        Utilisateur user = users.findById(userId).orElse(null);
        if (user == null) {
            return;
        }
        user.setTentativesEchouees(0);
        user.setVerrouilleJusqua(null);
        user.setDerniereConnexion(Instant.now());
        users.save(user);
        audit.logAs(userId, ENTITY, userId, "LOGIN", null, null, null);
    }
}
