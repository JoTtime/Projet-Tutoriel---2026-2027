package cm.saintjean.deliberation.audit.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.audit.entity.AuditLog;
import cm.saintjean.deliberation.audit.repository.AuditLogRepository;
import cm.saintjean.deliberation.security.UserPrincipal;
import java.util.List;
import java.util.Map;
import org.hibernate.annotations.Immutable;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/** PB-06: audit entries record author, entity, old/new values, reason, IP and school in the same transaction. */
class AuditServiceTest {

    private AuditLogRepository repository;
    private AuditService service;

    @BeforeEach
    void setUp() {
        repository = mock(AuditLogRepository.class);
        when(repository.save(any(AuditLog.class))).thenAnswer(call -> call.getArgument(0));
        service = new AuditService(repository);

        UserPrincipal principal = new UserPrincipal(9L, "auditor.one", "hash", true, true,
            List.of("CUSTOM"), List.of("VIEW_AUDIT"), 0, false);
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("10.20.30.40");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
        RequestContextHolder.resetRequestAttributes();
    }

    @Test
    void logInSchoolRecordsAuthorEntityOldNewReasonIpAndSchool() {
        Map<String, Object> before = Map.of("statut", "OUVERTE");
        Map<String, Object> after = Map.of("statut", "CLOTUREE");

        service.logInSchool(3L, "Deliberation", 77L, "CLOSE", before, after, "End of session");

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(repository).save(captor.capture());
        AuditLog saved = captor.getValue();

        assertEquals("Deliberation", saved.getEntite());
        assertEquals(77L, saved.getEntiteId());
        assertEquals("CLOSE", saved.getAction());
        assertEquals(before, saved.getAncienneValeur());
        assertEquals(after, saved.getNouvelleValeur());
        assertEquals("End of session", saved.getMotif());
        assertEquals(9L, saved.getUtilisateurId());
        assertEquals("10.20.30.40", saved.getAdresseIp());
        assertEquals(3L, saved.getEcoleId());
    }

    @Test
    void logAsUsesExplicitActorAndTruncatesLongReasons() {
        SecurityContextHolder.clearContext();
        String longReason = "x".repeat(1200);

        service.logAs(5L, "Utilisateur", 5L, "LOGIN_FAILED", null, Map.of("attempts", 3), longReason);

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(repository).save(captor.capture());
        AuditLog saved = captor.getValue();

        assertEquals(5L, saved.getUtilisateurId());
        assertNull(saved.getEcoleId());
        assertEquals(1000, saved.getMotif().length());
    }

    @Test
    void auditLogIsImmutableAndRecordedTransactionally() throws NoSuchMethodException {
        assertTrue(AuditLog.class.isAnnotationPresent(Immutable.class),
            "AuditLog entity must stay @Immutable (append-only)");
        assertNotNull(AuditService.class.getMethod("log", String.class, Long.class, String.class,
            Map.class, Map.class, String.class).getAnnotation(Transactional.class));
        assertNotNull(AuditService.class.getMethod("logInSchool", Long.class, String.class, Long.class, String.class,
            Map.class, Map.class, String.class).getAnnotation(Transactional.class));
    }
}
