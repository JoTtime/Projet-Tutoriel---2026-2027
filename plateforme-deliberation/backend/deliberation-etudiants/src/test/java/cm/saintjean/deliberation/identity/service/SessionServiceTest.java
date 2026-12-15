package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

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
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

/** PB-07: signing out ends the session, an unused session ends after the configured delay, the token's end still applies. */
class SessionServiceTest {

    private static final String SECRET = "unit-test-secret-0123456789-abcdefghijklmnop";

    private SessionUtilisateurRepository repository;
    private AuditService audit;
    private SessionService service;

    @BeforeEach
    void setUp() {
        repository = mock(SessionUtilisateurRepository.class);
        audit = mock(AuditService.class);
        when(repository.save(any(SessionUtilisateur.class))).thenAnswer(call -> call.getArgument(0));
        service = new SessionService(repository, audit, new JwtService(SECRET, 8, 12), 30, 20);
    }

    /** A session of user 7 whose last activity was `minutesAgo` minutes ago. */
    private SessionUtilisateur stored(ClientType client, long minutesAgo) {
        SessionUtilisateur session = new SessionUtilisateur(7L, client, Instant.now().minus(Duration.ofMinutes(minutesAgo)),
            Duration.ofHours(12));
        when(repository.findById(session.getId())).thenReturn(Optional.of(session));
        return session;
    }

    @Test
    void openSessionLastsAsLongAsTheTokenOfItsClient() {
        SessionUtilisateur web = service.open(7L, ClientType.WEB, "pc");
        SessionUtilisateur mobile = service.open(7L, ClientType.MOBILE, "phone");
        assertEquals(Duration.ofHours(8), Duration.between(web.getCreeLe(), web.getExpireLe()));
        assertEquals(Duration.ofHours(12), Duration.between(mobile.getCreeLe(), mobile.getExpireLe()));
        assertFalse(web.estTerminee());
    }

    @Test
    void inactivityDelayIsConfiguredPerClient() {
        assertEquals(30 * 60, service.getIdleTimeoutSeconds(ClientType.WEB));
        assertEquals(20 * 60, service.getIdleTimeoutSeconds(ClientType.MOBILE));
        assertThrows(IllegalStateException.class,
            () -> new SessionService(repository, audit, new JwtService(SECRET, 8, 12), 0, 20));
    }

    @Test
    void recentlyUsedSessionIsActiveAndItsActivityIsNoted() {
        SessionUtilisateur session = stored(ClientType.WEB, 10);
        Instant before = session.getDerniereActivite();

        assertEquals(SessionService.Status.ACTIVE, service.check(session.getId(), 7L));
        assertTrue(session.getDerniereActivite().isAfter(before));
        verify(audit, never()).logAs(anyLong(), anyString(), anyLong(), anyString(), any(), any(), any());
    }

    @Test
    void sessionUnusedLongerThanTheDelayEndsAndIsLogged() {
        SessionUtilisateur session = stored(ClientType.WEB, 33);   // 30 min + 2 min of grace exceeded

        assertEquals(SessionService.Status.IDLE, service.check(session.getId(), 7L));
        assertEquals(MotifFin.INACTIVITE, session.getMotifFin());
        verify(audit).logAs(eq(7L), eq("Utilisateur"), eq(7L), eq("SESSION_TIMEOUT"), any(), any(), any());
        assertEquals(SessionService.Status.ENDED, service.check(session.getId(), 7L));
    }

    @Test
    void graceKeepsTheSessionOpenUntilTheAppHasSignedThePersonOut() {
        assertEquals(SessionService.Status.ACTIVE, service.check(stored(ClientType.WEB, 31).getId(), 7L));
        assertEquals(SessionService.Status.IDLE, service.check(stored(ClientType.MOBILE, 23).getId(), 7L));
    }

    @Test
    void signedOutSessionIsRefused() {
        SessionUtilisateur session = stored(ClientType.WEB, 1);
        service.end(session.getId(), MotifFin.DECONNEXION);

        assertEquals(MotifFin.DECONNEXION, session.getMotifFin());
        assertEquals(SessionService.Status.ENDED, service.check(session.getId(), 7L));
    }

    @Test
    void unknownMissingOrForeignSessionIsRefused() {
        assertEquals(SessionService.Status.ENDED, service.check(null, 7L));
        assertEquals(SessionService.Status.ENDED, service.check(UUID.randomUUID(), 7L));
        assertEquals(SessionService.Status.ENDED, service.check(stored(ClientType.WEB, 1).getId(), 8L));
    }

    @Test
    void sessionPastItsEndIsRefusedEvenIfUsedRecently() {
        SessionUtilisateur session = new SessionUtilisateur(7L, ClientType.WEB, Instant.now().minus(Duration.ofHours(9)),
            Duration.ofHours(8));
        session.noterActivite(Instant.now());
        when(repository.findById(session.getId())).thenReturn(Optional.of(session));

        assertEquals(SessionService.Status.ENDED, service.check(session.getId(), 7L));
    }

    @Test
    void endingTwiceKeepsTheFirstReason() {
        SessionUtilisateur session = stored(ClientType.WEB, 1);
        session.terminer(Instant.now(), MotifFin.INACTIVITE);
        session.terminer(Instant.now(), MotifFin.DECONNEXION);
        assertEquals(MotifFin.INACTIVITE, session.getMotifFin());
    }

    @Test
    void passwordChangeEndsEveryOpenSessionOfThePerson() {
        service.endAllOf(7L, MotifFin.MOT_DE_PASSE);
        verify(repository).endAllOfUser(eq(7L), any(Instant.class), eq(MotifFin.MOT_DE_PASSE));
        assertNull(service.get(null));
    }

    // ------------------------------------------------------------- one open session per account (V12)

    /** An open session of user 7 on that device, last used `minutesAgo` minutes ago. */
    private SessionUtilisateur openOn(String device, ClientType client, long minutesAgo) {
        return new SessionUtilisateur(7L, client, device, Instant.now().minus(Duration.ofMinutes(minutesAgo)),
            Duration.ofHours(12));
    }

    @Test
    void signInOnAnotherDeviceIsRefusedWhileTheSessionIsOpen() {
        SessionUtilisateur phone = openOn("phone-a", ClientType.MOBILE, 5);
        when(repository.findOpenOfUser(7L)).thenReturn(List.of(phone));

        AuthException refused = assertThrows(AuthException.class, () -> service.open(7L, ClientType.MOBILE, "phone-b"));
        assertEquals(HttpStatus.CONFLICT, refused.getStatus());
        assertEquals(List.of(AuthException.ALREADY_SIGNED_IN, "idleMinutes:20"), refused.details());
        assertFalse(phone.estTerminee());
        verify(repository, never()).save(any(SessionUtilisateur.class));
    }

    @Test
    void theSameDeviceSignsInAgainAndReplacesItsSession() {
        SessionUtilisateur before = openOn("phone-a", ClientType.MOBILE, 5);
        when(repository.findOpenOfUser(7L)).thenReturn(List.of(before));

        SessionUtilisateur after = service.open(7L, ClientType.MOBILE, "phone-a");
        assertEquals(MotifFin.REMPLACEE, before.getMotifFin());
        assertEquals("phone-a", after.getAppareil());
        assertFalse(after.estTerminee());
    }

    @Test
    void sessionUnusedLongerThanTheDelayNoLongerBlocks() {
        SessionUtilisateur forgotten = openOn("pc", ClientType.WEB, 33);   // 30 min + 2 min of grace exceeded
        when(repository.findOpenOfUser(7L)).thenReturn(List.of(forgotten));

        service.open(7L, ClientType.MOBILE, "phone");
        assertEquals(MotifFin.INACTIVITE, forgotten.getMotifFin());
    }

    @Test
    void sessionOpenedWithoutDeviceCountsAsAnotherDevice() {
        when(repository.findOpenOfUser(7L)).thenReturn(List.of(openOn(null, ClientType.WEB, 1)));

        assertThrows(AuthException.class, () -> service.open(7L, ClientType.WEB, "pc"));
        assertThrows(AuthException.class, () -> service.open(7L, ClientType.WEB, null));
    }

    @Test
    void signInsOfOnePersonAreSerialised() {
        service.open(7L, ClientType.WEB, "pc");
        verify(repository).lockUser(7L);
    }
}
