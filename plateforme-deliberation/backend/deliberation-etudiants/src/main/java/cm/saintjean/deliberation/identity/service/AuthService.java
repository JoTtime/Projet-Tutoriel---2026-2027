package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.AuthException;
import cm.saintjean.deliberation.identity.dto.LoginRequest;
import cm.saintjean.deliberation.identity.dto.LoginResponse;
import cm.saintjean.deliberation.identity.dto.LogoutRequest;
import cm.saintjean.deliberation.identity.dto.SessionResponse;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.entity.SessionUtilisateur;
import cm.saintjean.deliberation.identity.entity.SessionUtilisateur.MotifFin;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.security.CurrentUser;
import cm.saintjean.deliberation.security.JwtService;
import cm.saintjean.deliberation.security.UserPrincipal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

/**
 * Login (UC-01 / UC-02, algorithm A1). Deliberately NOT @Transactional: failed-attempt counters are
 * saved by LoginAttemptService in their own transaction, so they survive the exception thrown below.
 *
 * Order of the checks: the password first, so that nothing about an account (existence, lock,
 * status) is revealed to someone who does not know its password; then the lock, the status and the
 * client. An unknown account costs the same password hash computation as a known one.
 */
@Service
public class AuthService {

    static final String INVALID_CREDENTIALS = "Invalid username or password";
    static final String WRONG_CLIENT_MESSAGE = "Use the application provided for your role";

    private final UtilisateurRepository users;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final LoginAttemptService attempts;
    private final AuditService audit;
    private final UserMapper mapper;
    private final SessionService sessions;
    /** Hash compared with when the account does not exist, to keep the response time the same. */
    private final String unknownAccountHash;

    public AuthService(UtilisateurRepository users, PasswordEncoder passwordEncoder, JwtService jwtService,
                       LoginAttemptService attempts, AuditService audit, UserMapper mapper, SessionService sessions) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.attempts = attempts;
        this.audit = audit;
        this.mapper = mapper;
        this.sessions = sessions;
        this.unknownAccountHash = passwordEncoder.encode("unknown-account-timing-guard");
    }

    public LoginResponse login(LoginRequest request) {
        String login = request.login().trim();
        ClientType client = request.client();
        Utilisateur user = findByLoginOrEmail(login);

        if (user == null) {
            passwordEncoder.matches(request.password(), unknownAccountHash);
            attempts.recordUnknownLogin(login);
            throw new AuthException(HttpStatus.UNAUTHORIZED, INVALID_CREDENTIALS);
        }
        boolean locked = user.isLocked(Instant.now());
        if (!passwordEncoder.matches(request.password(), user.getMotDePasse())) {
            if (!locked) {
                attempts.recordFailure(user.getId());
            }
            throw new AuthException(HttpStatus.UNAUTHORIZED, INVALID_CREDENTIALS);
        }
        if (locked) {
            throw new AuthException(HttpStatus.LOCKED,
                "Account temporarily locked after too many failed attempts. Try again later or contact an administrator");
        }
        if (!user.isActif()) {
            attempts.recordDisabledAttempt(user.getId());
            throw new AuthException(HttpStatus.FORBIDDEN, "Account disabled. Contact administrator", AuthException.ACCOUNT_DISABLED);
        }
        if (!user.isInActiveSchool()) {
            attempts.recordDisabledAttempt(user.getId());
            throw new AuthException(HttpStatus.FORBIDDEN, "Your school is deactivated. Contact administrator",
                AuthException.ACCOUNT_DISABLED);
        }
        if (!WorkspaceResolver.allowedClients(user.getRoles()).contains(client)) {
            attempts.recordWrongClient(user.getId(), client);
            throw new AuthException(HttpStatus.FORBIDDEN, WRONG_CLIENT_MESSAGE, AuthException.WRONG_CLIENT);
        }

        SessionUtilisateur session;
        try {
            session = sessions.open(user.getId(), client, request.deviceId());
        } catch (AuthException otherDevice) {
            attempts.recordOtherDevice(user.getId(), client);
            throw otherDevice;
        }
        attempts.recordSuccess(user.getId());

        UserPrincipal principal = UserPrincipal.from(user);
        Role primary = WorkspaceResolver.primary(user.getRoles(), client).orElse(null);
        return new LoginResponse(
            jwtService.generate(principal, client, session.getId()),
            "Bearer",
            jwtService.getExpiresInSeconds(client),
            mapper.toResponse(user),
            primary != null ? primary.getPageAccueil() : WorkspaceResolver.DEFAULT_PAGE,
            primary != null ? primary.getMenu() : List.of(),
            primary != null ? primary.getLibelle() : null,
            principal.getPermissions().stream().sorted().toList(),
            user.isDoitChangerMdp(),
            WorkspaceResolver.of(user.getRoles(), client),
            sessions.getIdleTimeoutSeconds(client));
    }

    /**
     * The "login" field accepts the e-mail address or the account login. An e-mail address is looked up as an
     * e-mail first, so that a stale login equal to that address can never hide its real owner.
     */
    private Utilisateur findByLoginOrEmail(String identifier) {
        if (identifier.contains("@")) {
            Utilisateur byEmail = users.findByEmailIgnoreCase(identifier).orElse(null);
            if (byEmail != null) {
                return byEmail;
            }
        }
        return users.findByLoginIgnoreCase(identifier).orElse(null);
    }

    /**
     * Ends the session of the token (PB-07): the token is refused from now on, even before it expires.
     * An app that signs the person out after the inactivity delay says so, and the audit trail records a timeout.
     */
    public void logout(UUID sessionId, ClientType client, LogoutRequest.Reason reason) {
        UserPrincipal principal = CurrentUser.require();
        boolean idle = reason == LogoutRequest.Reason.INACTIVITY;
        sessions.end(sessionId, idle ? MotifFin.INACTIVITE : MotifFin.DECONNEXION);
        audit.log("Utilisateur", principal.getId(), idle ? "SESSION_TIMEOUT" : "LOGOUT", null,
            client != null ? Map.of("client", client.name()) : null,
            idle ? "Signed out by the app after inactivity" : null);
    }

    /** The current session, for GET /auth/session (the request itself counts as activity). */
    public SessionResponse currentSession(UUID sessionId) {
        SessionUtilisateur session = sessions.get(sessionId);
        if (session == null) {
            throw new AuthException(HttpStatus.UNAUTHORIZED, "Your session has ended. Sign in again");
        }
        return new SessionResponse(session.getClient(), session.getCreeLe(), session.getDerniereActivite(),
            session.getExpireLe(), sessions.getIdleTimeoutSeconds(session.getClient()));
    }
}
