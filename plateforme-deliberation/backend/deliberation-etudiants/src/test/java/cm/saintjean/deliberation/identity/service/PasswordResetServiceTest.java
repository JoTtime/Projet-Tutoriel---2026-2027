package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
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
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.identity.entity.JetonReinitialisation;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.JetonReinitialisationRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

/** "Forgot password?" (A1): no account enumeration, hashed single-use token, expiry, policy, session revocation. */
class PasswordResetServiceTest {

    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private UtilisateurRepository users;
    private JetonReinitialisationRepository tokens;
    private CredentialMailService mail;
    private AuditService audit;
    private PasswordResetService service;
    private Utilisateur user;

    @BeforeEach
    void setUp() {
        users = mock(UtilisateurRepository.class);
        tokens = mock(JetonReinitialisationRepository.class);
        mail = mock(CredentialMailService.class);
        audit = mock(AuditService.class);
        service = new PasswordResetService(users, tokens, encoder, mail, audit, 30, 60, "https://delibero.example/");

        user = new Utilisateur();
        user.setLogin("admin");
        user.setNom("Nom");
        user.setPrenom("Prénom");
        user.setEmail("admin@demo.local");
        user.setActif(true);
        user.setMotDePasse(encoder.encode("Old@Password1"));
        ReflectionTestUtils.setField(user, "id", 7L);
        when(users.findByEmailIgnoreCase("admin@demo.local")).thenReturn(Optional.of(user));
        when(tokens.findFirstByUtilisateurIdOrderByCreeLeDesc(anyLong())).thenReturn(Optional.empty());
    }

    // ------------------------------------------------------------------ request

    @Test
    void anUnknownAddressSendsNothingAndSaysNothing() {
        when(users.findByEmailIgnoreCase("nobody@demo.local")).thenReturn(Optional.empty());

        service.request("nobody@demo.local");

        verify(mail, never()).sendPasswordReset(any(), anyString(), anyLong());
        verify(tokens, never()).save(any());
    }

    @Test
    void aDeactivatedAccountGetsNoLink() {
        user.setActif(false);

        service.request("admin@demo.local");

        verify(mail, never()).sendPasswordReset(any(), anyString(), anyLong());
    }

    @Test
    void aKnownAddressGetsALinkAndOnlyTheHashOfTheTokenIsStored() {
        service.request("  Admin@Demo.local ");

        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(mail).sendPasswordReset(eq(user), link.capture(), eq(30L));
        assertTrue(link.getValue().startsWith("https://delibero.example/reset-password?token="));   // no double slash
        String token = link.getValue().substring(link.getValue().indexOf("token=") + 6);

        ArgumentCaptor<JetonReinitialisation> saved = ArgumentCaptor.forClass(JetonReinitialisation.class);
        verify(tokens).save(saved.capture());
        String storedHash = (String) ReflectionTestUtils.getField(saved.getValue(), "jetonHash");
        assertNotEquals(token, storedHash);
        assertEquals(PasswordResetService.sha256(token), storedHash);
        assertEquals(64, storedHash.length());
        assertTrue(saved.getValue().isUsable(Instant.now().plusSeconds(29 * 60)));
        assertFalse(saved.getValue().isUsable(Instant.now().plusSeconds(31 * 60)));
        verify(tokens).deleteAllOfUser(7L);   // only the newest link works

        // audit_log.action is VARCHAR(20): a longer code makes the insert fail and the whole request roll back (409)
        ArgumentCaptor<String> action = ArgumentCaptor.forClass(String.class);
        verify(audit).logAs(eq(7L), anyString(), eq(7L), action.capture(), any(), any(), any());
        assertTrue(action.getValue().length() <= 20, "audit action too long: " + action.getValue());
    }

    @Test
    void twoRequestsGiveDifferentTokens() {
        service.request("admin@demo.local");
        service.request("admin@demo.local");

        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(mail, org.mockito.Mockito.times(2)).sendPasswordReset(any(), link.capture(), anyLong());
        assertNotEquals(link.getAllValues().get(0), link.getAllValues().get(1));
    }

    @Test
    void aSecondRequestWithinTheCooldownIsIgnored() {
        when(tokens.findFirstByUtilisateurIdOrderByCreeLeDesc(7L)).thenReturn(Optional.of(
            new JetonReinitialisation(user, "x".repeat(64), Instant.now().minusSeconds(10), Instant.now().plusSeconds(1700))));

        service.request("admin@demo.local");

        verify(mail, never()).sendPasswordReset(any(), anyString(), anyLong());
    }

    // ------------------------------------------------------------------ confirm

    private String issueToken(Instant expiresAt) {
        String token = "token-" + System.nanoTime();
        when(tokens.findByJetonHash(PasswordResetService.sha256(token))).thenReturn(Optional.of(
            new JetonReinitialisation(user, PasswordResetService.sha256(token), Instant.now().minusSeconds(60), expiresAt)));
        return token;
    }

    @Test
    void aValidTokenSetsThePasswordRevokesSessionsAndUnlocksTheAccount() {
        String token = issueToken(Instant.now().plusSeconds(600));
        user.setDoitChangerMdp(true);
        user.setTentativesEchouees(4);
        user.setVerrouilleJusqua(Instant.now().plusSeconds(300));
        int versionBefore = user.getVersionJeton();

        service.confirm(token, "New@Password2");

        assertTrue(encoder.matches("New@Password2", user.getMotDePasse()));
        assertFalse(user.isDoitChangerMdp());
        assertEquals(0, user.getTentativesEchouees());
        assertFalse(user.isLocked(Instant.now()));
        assertEquals(versionBefore + 1, user.getVersionJeton());   // every older session is revoked
        verify(users).save(user);
        verify(tokens).deleteAllOfUser(7L);                         // single use

        ArgumentCaptor<String> action = ArgumentCaptor.forClass(String.class);
        verify(audit).logAs(eq(7L), anyString(), eq(7L), action.capture(), any(), any(), any());
        assertTrue(action.getValue().length() <= 20, "audit action too long: " + action.getValue());
    }

    @Test
    void anUnknownTokenIsRefusedWithTheMachineReadableCode() {
        AuthException ex = assertThrows(AuthException.class, () -> service.confirm("never-issued", "New@Password2"));

        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        assertEquals(AuthException.INVALID_RESET_TOKEN, ex.getCode());
        verify(users, never()).save(any());
    }

    @Test
    void anExpiredTokenIsRefused() {
        String token = issueToken(Instant.now().minusSeconds(1));

        AuthException ex = assertThrows(AuthException.class, () -> service.confirm(token, "New@Password2"));

        assertEquals(AuthException.INVALID_RESET_TOKEN, ex.getCode());
        assertTrue(encoder.matches("Old@Password1", user.getMotDePasse()));
    }

    @Test
    void aTokenOfADeactivatedAccountIsRefused() {
        String token = issueToken(Instant.now().plusSeconds(600));
        user.setActif(false);

        assertThrows(AuthException.class, () -> service.confirm(token, "New@Password2"));
    }

    @Test
    void aWeakPasswordIsRefusedAndTheTokenIsNotConsumed() {
        String token = issueToken(Instant.now().plusSeconds(600));

        assertThrows(BusinessException.class, () -> service.confirm(token, "weak"));

        assertTrue(encoder.matches("Old@Password1", user.getMotDePasse()));
        verify(tokens, never()).deleteAllOfUser(anyLong());   // the person can try another password with the same link
    }
}
