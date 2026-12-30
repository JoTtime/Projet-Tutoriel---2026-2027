package cm.saintjean.deliberation.security;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import cm.saintjean.deliberation.audit.service.AuditService;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.expression.spel.standard.SpelExpressionParser;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.authorization.AuthorizationDeniedException;
import org.springframework.security.authorization.ExpressionAuthorizationDecision;
import org.springframework.security.core.context.SecurityContextHolder;

/** PB-02: an action refused with 403 leaves a line in the audit log. */
class AccessDenialAuditTest {

    private final AuditService audit = mock(AuditService.class);
    private final AccessDenialAudit denials = new AccessDenialAudit(audit);
    private final MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/users");

    @BeforeEach
    void signIn() {
        UserPrincipal auditor = new UserPrincipal(7L, "auditeur.sji", "hash", true, true,
            List.of("AUDITEUR"), List.of("VIEW_AUDIT"), 0, false);
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(auditor, null, auditor.getAuthorities()));
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void aRefusedActionIsLoggedWithItsAuthorOperationAndRule() {
        String rule = "hasAuthority('MANAGE_USERS')";
        denials.record(request, new AuthorizationDeniedException("Access Denied",
            new ExpressionAuthorizationDecision(false, new SpelExpressionParser().parseExpression(rule))));

        verify(audit).log(eq("Utilisateur"), eq(7L), eq("SECURITY_VIOLATION"), isNull(),
            eq(Map.of("operation", "GET /api/v1/users", "rule", rule)), any());
    }

    @Test
    void aRefusalWithoutARuleIsLoggedToo() {
        denials.record(request, new AccessDeniedException("Access Denied"));

        verify(audit).log(eq("Utilisateur"), eq(7L), eq("SECURITY_VIOLATION"), isNull(),
            eq(Map.of("operation", "GET /api/v1/users")), any());
    }

    @Test
    void theRefusalStillAnswersWhenTheAuditLogCannotBeWritten() {
        doThrow(new IllegalStateException("database down")).when(audit).log(any(), any(), any(), any(), any(), any());

        assertDoesNotThrow(() -> denials.record(request, new AccessDeniedException("Access Denied")));
    }

    @Test
    void theActionFitsTheColumnOfTheAuditLog() {
        assertTrue(AccessDenialAudit.ACTION.length() <= 20);   // audit_log.action is VARCHAR(20)
    }
}
