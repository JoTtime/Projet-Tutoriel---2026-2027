package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.AuthException;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.SessionUtilisateur;
import cm.saintjean.deliberation.identity.entity.SessionUtilisateur.MotifFin;
import cm.saintjean.deliberation.identity.repository.SessionUtilisateurRepository;
import cm.saintjean.deliberation.security.JwtService;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sign-in sessions (PB-07, design M1 Session). Every token carries the id of its session; a request is accepted
 * only while that session is open. A session ends when the person signs out, when the password changes, after a
 * period without activity (configurable per client) and at the latest when the token expires.
 *
 * The apps sign the person out themselves when the delay runs out, and tell the server why. The server keeps a
 * short grace period on top of the delay, so that it ends a session on its own only when the app could not
 * (browser tab closed, phone asleep).
 *
 * One open session per account (V12): while a person is signed in on one device, signing in on another one is
 * refused until that session ends. The same device may sign in again (its id is kept by the app).
 */
@Service
public class SessionService {

    /** How a request's session was found. */
    public enum Status {
        ACTIVE,
        /** Signed out, replaced after a password change, past its end, or unknown. */
        ENDED,
        /** Unused for longer than the inactivity delay: ended now. */
        IDLE
    }

    static final Duration GRACE = Duration.ofMinutes(2);
    static final String ENTITY = "Utilisateur";
    static final String OTHER_DEVICE_MESSAGE = "This account is already signed in on another device. Sign out there "
        + "first; without activity, that session ends by itself after %d minutes";
    /** Longest device id accepted (the apps send a UUID). */
    static final int DEVICE_MAX = 64;

    private final SessionUtilisateurRepository sessions;
    private final AuditService audit;
    private final JwtService jwtService;
    private final Duration webIdle;
    private final Duration mobileIdle;

    public SessionService(SessionUtilisateurRepository sessions, AuditService audit, JwtService jwtService,
                          @Value("${app.security.idle-minutes-web:30}") long webIdleMinutes,
                          @Value("${app.security.idle-minutes-mobile:30}") long mobileIdleMinutes) {
        if (webIdleMinutes < 1 || mobileIdleMinutes < 1) {
            throw new IllegalStateException("app.security.idle-minutes-web and -mobile must be at least 1");
        }
        this.sessions = sessions;
        this.audit = audit;
        this.jwtService = jwtService;
        this.webIdle = Duration.ofMinutes(webIdleMinutes);
        this.mobileIdle = Duration.ofMinutes(mobileIdleMinutes);
    }

    /**
     * Opens the session of a successful sign-in; it lasts as long as the token of that client.
     * Refused (409 ALREADY_SIGNED_IN) while the account has an open session on another device. A session of the
     * same device is replaced; one unused for longer than its delay is ended here.
     *
     * @param device the id the app keeps on the device; null when the app sends none (it then matches no session)
     */
    @Transactional
    public SessionUtilisateur open(Long userId, ClientType client, String device) {
        Instant now = Instant.now();
        sessions.lockUser(userId);
        sessions.deleteExpiredBefore(now.minus(Duration.ofDays(30)));   // housekeeping, no scheduler needed
        String appareil = device == null || device.isBlank() || device.length() > DEVICE_MAX ? null : device.trim();
        for (SessionUtilisateur open : sessions.findOpenOfUser(userId)) {
            if (!now.isBefore(open.getExpireLe())) {
                continue;   // past the end of its token: refused anyway
            }
            if (open.estInactive(now, idleTimeout(open.getClient()).plus(GRACE))) {
                open.terminer(now, MotifFin.INACTIVITE);
            } else if (open.memeAppareil(appareil)) {
                open.terminer(now, MotifFin.REMPLACEE);
            } else {
                long minutes = idleTimeout(open.getClient()).toMinutes();
                throw new AuthException(HttpStatus.CONFLICT, OTHER_DEVICE_MESSAGE.formatted(minutes),
                    AuthException.ALREADY_SIGNED_IN, List.of("idleMinutes:" + minutes));
            }
        }
        return sessions.save(new SessionUtilisateur(userId, client, appareil, now, jwtService.lifetime(client)));
    }

    /** Checks the session of a request and notes the activity. An idle session is ended here and logged. */
    @Transactional
    public Status check(UUID sessionId, Long userId) {
        if (sessionId == null) {
            return Status.ENDED;
        }
        SessionUtilisateur session = sessions.findById(sessionId).orElse(null);
        Instant now = Instant.now();
        if (session == null || !session.getUtilisateurId().equals(userId)
            || session.estTerminee() || !now.isBefore(session.getExpireLe())) {
            return Status.ENDED;
        }
        if (session.estInactive(now, idleTimeout(session.getClient()).plus(GRACE))) {
            session.terminer(now, MotifFin.INACTIVITE);
            audit.logAs(userId, ENTITY, userId, "SESSION_TIMEOUT", null,
                Map.of("client", session.getClient().name(), "derniereActivite", session.getDerniereActivite().toString()),
                "Ended by the server after inactivity");
            return Status.IDLE;
        }
        session.noterActivite(now);
        return Status.ACTIVE;
    }

    /** Ends one session: the person signed out, or their app did it after the inactivity delay. */
    @Transactional
    public void end(UUID sessionId, MotifFin motif) {
        if (sessionId != null) {
            sessions.findById(sessionId).ifPresent(s -> s.terminer(Instant.now(), motif));
        }
    }

    /** Ends every open session of a person (password changed). */
    @Transactional
    public void endAllOf(Long userId, MotifFin motif) {
        sessions.endAllOfUser(userId, Instant.now(), motif);
    }

    @Transactional(readOnly = true)
    public SessionUtilisateur get(UUID sessionId) {
        return sessionId == null ? null : sessions.findById(sessionId).orElse(null);
    }

    public Duration idleTimeout(ClientType client) {
        return client == ClientType.MOBILE ? mobileIdle : webIdle;
    }

    public long getIdleTimeoutSeconds(ClientType client) {
        return idleTimeout(client).toSeconds();
    }
}
