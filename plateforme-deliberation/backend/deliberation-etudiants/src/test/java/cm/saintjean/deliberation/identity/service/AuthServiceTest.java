package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.AuthException;
import cm.saintjean.deliberation.identity.dto.LoginRequest;
import cm.saintjean.deliberation.identity.dto.LoginResponse;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.entity.SessionUtilisateur;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.SessionUtilisateurRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.security.JwtService;
import cm.saintjean.deliberation.security.UserPrincipal;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

/** Login with the account login or the e-mail, the client check (A1, NFR-11), the lock and the failure cases. */
class AuthServiceTest {

    private static final String SECRET = "unit-test-secret-0123456789-abcdefghijklmnop";
    private static final String PASSWORD = "Demo@2026";

    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private UtilisateurRepository users;
    private LoginAttemptService attempts;
    private AuthService service;
    private SessionUtilisateurRepository sessionRepository;
    private JwtService jwt;
    private Utilisateur admin;
    private Utilisateur jury;

    @BeforeEach
    void setUp() {
        users = mock(UtilisateurRepository.class);
        attempts = mock(LoginAttemptService.class);
        JwtService jwt = new JwtService(SECRET, 8, 12);
        sessionRepository = mock(SessionUtilisateurRepository.class);
        when(sessionRepository.save(any(SessionUtilisateur.class))).thenAnswer(call -> call.getArgument(0));
        service = new AuthService(users, encoder, jwt, attempts, mock(AuditService.class), new UserMapper(),
            new SessionService(sessionRepository, mock(AuditService.class), jwt, 30, 20));
        this.jwt = jwt;

        admin = account("admin", "admin@demo.local", 7L, "ADMIN");     // works on the web
        jury = account("mbarga", "mbarga@demo.local", 8L, "JURY");     // works on the mobile application

        // Same behaviour as the database queries: case-insensitive match on login / e-mail.
        when(users.findByLoginIgnoreCase(anyString())).thenAnswer(call -> {
            String login = call.getArgument(0);
            return "admin".equalsIgnoreCase(login) ? Optional.of(admin)
                : "mbarga".equalsIgnoreCase(login) ? Optional.of(jury) : Optional.empty();
        });
        when(users.findByEmailIgnoreCase(anyString())).thenAnswer(call -> {
            String email = call.getArgument(0);
            return "admin@demo.local".equalsIgnoreCase(email) ? Optional.of(admin)
                : "mbarga@demo.local".equalsIgnoreCase(email) ? Optional.of(jury) : Optional.empty();
        });
    }

    @Test
    void signInOpensASessionCarriedByTheToken() {
        LoginResponse response = service.login(new LoginRequest("admin", PASSWORD, ClientType.WEB));

        ArgumentCaptor<SessionUtilisateur> saved = ArgumentCaptor.forClass(SessionUtilisateur.class);
        verify(sessionRepository).save(saved.capture());
        assertEquals(7L, saved.getValue().getUtilisateurId());
        assertEquals(ClientType.WEB, saved.getValue().getClient());
        assertEquals(saved.getValue().getId(), JwtService.sessionOf(jwt.parse(response.accessToken())));
    }

    @Test
    void theInactivityDelayOfTheClientIsSentWithTheSignIn() {
        assertEquals(30 * 60, service.login(new LoginRequest("admin", PASSWORD, ClientType.WEB)).idleTimeoutSeconds());
        assertEquals(20 * 60, service.login(new LoginRequest("mbarga", PASSWORD, ClientType.MOBILE)).idleTimeoutSeconds());
    }

    @Test
    void signsInWithTheLogin() {
        LoginResponse response = service.login(new LoginRequest("admin", PASSWORD, ClientType.WEB));
        assertNotNull(response.accessToken());
        assertEquals("Bearer", response.tokenType());
        assertEquals("admin@demo.local", response.user().email());
        assertFalse(response.mustChangePassword());
    }

    @Test
    void signsInWithTheEmailAddressIgnoringCase() {
        LoginResponse response = service.login(new LoginRequest("  Admin@Demo.local ", PASSWORD, ClientType.WEB));
        assertEquals("admin", response.user().login());
    }

    @Test
    void theSignInCarriesThePermissionsAndTheNameOfTheRole() {
        Role role = admin.getRoles().iterator().next();
        when(role.getLibelle()).thenReturn("Registrar");
        when(role.getPermissions()).thenReturn(Set.of("VIEW_ARCHIVES", "GENERATE_PV"));
        LoginResponse response = service.login(new LoginRequest("admin", PASSWORD, ClientType.WEB));
        assertEquals("Registrar", response.roleLabel());
        assertEquals(List.of("GENERATE_PV", "VIEW_ARCHIVES"), response.permissions());
    }

    @Test
    void sessionLengthDependsOnTheClient() {
        assertEquals(8 * 3600, service.login(new LoginRequest("admin", PASSWORD, ClientType.WEB)).expiresInSeconds());
        assertEquals(12 * 3600, service.login(new LoginRequest("mbarga", PASSWORD, ClientType.MOBILE)).expiresInSeconds());
    }

    @Test
    void wrongPasswordIs401AndIsCounted() {
        AuthException ex = assertThrows(AuthException.class,
            () -> service.login(new LoginRequest("admin@demo.local", "Another@2026", ClientType.WEB)));
        assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatus());
        verify(attempts).recordFailure(admin.getId());
        verify(attempts, never()).recordSuccess(anyLong());
    }

    @Test
    void unknownAccountIs401WithTheSameMessage() {
        AuthException ex = assertThrows(AuthException.class,
            () -> service.login(new LoginRequest("ghost@demo.local", PASSWORD, ClientType.WEB)));
        assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatus());
        assertEquals(AuthService.INVALID_CREDENTIALS, ex.getMessage());
    }

    @Test
    void disabledAccountIs403() {
        admin.setActif(false);
        AuthException ex = assertThrows(AuthException.class,
            () -> service.login(new LoginRequest("admin@demo.local", PASSWORD, ClientType.WEB)));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    // ------------------------------------------------------------------ lock (no account enumeration)

    @Test
    void lockedAccountWithAWrongPasswordLooksLikeAnyWrongPassword() {
        admin.setVerrouilleJusqua(Instant.now().plusSeconds(600));
        AuthException ex = assertThrows(AuthException.class,
            () -> service.login(new LoginRequest("admin", "Another@2026", ClientType.WEB)));
        assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatus());
        assertEquals(AuthService.INVALID_CREDENTIALS, ex.getMessage());
        verify(attempts, never()).recordFailure(anyLong());   // a locked account does not count further attempts
    }

    @Test
    void lockIsOnlyRevealedToSomeoneWhoKnowsThePassword() {
        admin.setVerrouilleJusqua(Instant.now().plusSeconds(600));
        AuthException ex = assertThrows(AuthException.class,
            () -> service.login(new LoginRequest("admin", PASSWORD, ClientType.WEB)));
        assertEquals(HttpStatus.LOCKED, ex.getStatus());
        verify(attempts, never()).recordSuccess(anyLong());
    }

    // ------------------------------------------------------------------ client check (A1, NFR-11)

    @Test
    void administratorCannotSignInFromTheMobileApplication() {
        AuthException ex = assertThrows(AuthException.class,
            () -> service.login(new LoginRequest("admin", PASSWORD, ClientType.MOBILE)));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
        assertEquals(AuthException.WRONG_CLIENT, ex.getCode());
        verify(attempts).recordWrongClient(admin.getId(), ClientType.MOBILE);
        verify(attempts, never()).recordSuccess(anyLong());
    }

    @Test
    void juryMemberCannotSignInFromTheWebClient() {
        AuthException ex = assertThrows(AuthException.class,
            () -> service.login(new LoginRequest("mbarga", PASSWORD, ClientType.WEB)));
        assertEquals(AuthException.WRONG_CLIENT, ex.getCode());
    }

    @Test
    void wrongClientIsOnlyAnnouncedAfterTheCorrectPassword() {
        AuthException ex = assertThrows(AuthException.class,
            () -> service.login(new LoginRequest("admin", "Another@2026", ClientType.MOBILE)));
        assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatus());
        assertEquals(null, ex.getCode());
    }

    @Test
    void personWithRolesOnBothClientsGetsTheDashboardOfTheClientUsed() {
        Role web = role("GESTIONNAIRE");
        Role mobile = role("JURY");
        Utilisateur both = account("both", "both@demo.local", 9L, "GESTIONNAIRE");
        both.setRoles(new HashSet<>(Set.of(web, mobile)));
        when(users.findByLoginIgnoreCase("both")).thenReturn(Optional.of(both));

        assertEquals("/academic",
            service.login(new LoginRequest("both", PASSWORD, ClientType.WEB)).dashboardPath());
        assertEquals("/tabs/home",
            service.login(new LoginRequest("both", PASSWORD, ClientType.MOBILE)).dashboardPath());
    }

    @Test
    void signInIsRefusedWhileTheAccountIsSignedInOnAnotherDevice() {
        when(sessionRepository.findOpenOfUser(8L)).thenReturn(java.util.List.of(
            new SessionUtilisateur(8L, ClientType.MOBILE, "phone-a", Instant.now(), java.time.Duration.ofHours(12))));

        AuthException refused = assertThrows(AuthException.class,
            () -> service.login(new LoginRequest("mbarga", PASSWORD, ClientType.MOBILE, "phone-b")));
        assertEquals(HttpStatus.CONFLICT, refused.getStatus());
        verify(attempts).recordOtherDevice(8L, ClientType.MOBILE);
        verify(attempts, never()).recordSuccess(anyLong());

        // the same phone may sign in again
        assertNotNull(service.login(new LoginRequest("mbarga", PASSWORD, ClientType.MOBILE, "phone-a")).accessToken());
    }

    @Test
    void temporaryPasswordIsReportedSoTheClientAsksForANewOne() {
        admin.setDoitChangerMdp(true);
        assertTrue(service.login(new LoginRequest("admin", PASSWORD, ClientType.WEB)).mustChangePassword());
    }

    @Test
    void accountInDeactivatedSchoolOnlyCannotSignInAndPrincipalIsDisabled() {
        Ecole inactive = new Ecole("OLD", "Old School");
        inactive.setActif(false);
        jury.setEcoles(new HashSet<>(Set.of(inactive)));

        assertFalse(jury.isInActiveSchool());
        assertFalse(UserPrincipal.from(jury).isEnabled());
        AuthException ex = assertThrows(AuthException.class,
            () -> service.login(new LoginRequest("mbarga", PASSWORD, ClientType.MOBILE)));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
        assertEquals(AuthException.ACCOUNT_DISABLED, ex.getCode());
        assertEquals("Your school is deactivated. Contact administrator", ex.getMessage());

        // Belonging to at least one active school keeps access
        Ecole active = new Ecole("NEW", "New School");
        jury.getEcoles().add(active);
        assertTrue(jury.isInActiveSchool());
        assertTrue(UserPrincipal.from(jury).isEnabled());
    }

    // ------------------------------------------------------------------ helpers

    private Utilisateur account(String login, String email, long id, String roleCode) {
        Utilisateur user = new Utilisateur();
        user.setLogin(login);
        user.setNom("Nom");
        user.setPrenom("Prénom");
        user.setEmail(email);
        user.setActif(true);
        user.setMotDePasse(encoder.encode(PASSWORD));
        user.setRoles(new HashSet<>(Set.of(role(roleCode))));
        ReflectionTestUtils.setField(user, "id", id);
        return user;
    }

    private static Role role(String code) {
        Role role = mock(Role.class);
        when(role.getCode()).thenReturn(code);
        when(role.getLibelle()).thenReturn(code);
        boolean mobile = "JURY".equals(code);
        when(role.getClient()).thenReturn(mobile ? ClientType.MOBILE : ClientType.WEB);
        when(role.getPageAccueil()).thenReturn(mobile ? "/tabs/home" : "ADMIN".equals(code) ? "/administration" : "/academic");
        when(role.getMenu()).thenReturn(java.util.List.of());
        return role;
    }
}
