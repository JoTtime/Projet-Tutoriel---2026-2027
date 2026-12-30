package cm.saintjean.deliberation.security;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.expression.EvaluationException;
import org.springframework.expression.spel.standard.SpelExpressionParser;
import org.springframework.expression.spel.support.StandardEvaluationContext;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

/** PB-02: one service checks the permissions of the user's roles, whatever the roles are called. */
class AccessControlServiceTest {

    private final AccessControlService access = new AccessControlService();

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void aHeldPermissionIsAllowedAndAnotherIsNot() {
        signInWith("MANAGE_USERS");
        assertTrue(access.can(Permission.MANAGE_USERS));
        assertFalse(access.can(Permission.VIEW_AUDIT));
    }

    @Test
    void onePermissionOfTheListIsEnough() {
        signInWith("VIEW_AUDIT");
        assertTrue(access.can(Permission.OPEN_DELIBERATION, Permission.VIEW_AUDIT));
        assertFalse(access.can(Permission.OPEN_DELIBERATION, Permission.DECIDE));
    }

    @Test
    void nobodySignedInMayDoNothing() {
        assertFalse(access.can(Permission.VIEW_STATISTICS));
    }

    @Test
    void theRuleWrittenOnTheOperationsCallsTheService() {
        signInWith("VIEW_AUDIT");
        assertTrue(evaluate("@access.can('VIEW_AUDIT')"));
        assertTrue(evaluate("@access.can('OPEN_DELIBERATION', 'VIEW_AUDIT')"));
        assertFalse(evaluate("@access.can('MANAGE_USERS')"));
    }

    @Test
    void aMisspelledPermissionIsAnErrorNeverAnAccess() {
        signInWith("MANAGE_USERS");
        assertThrows(EvaluationException.class, () -> evaluate("@access.can('MANAGE_USER')"));
    }

    @Test
    void thePermissionsOfAnotherAccountComeFromAllItsRoles() {
        Utilisateur user = new Utilisateur();
        user.setRoles(Set.of(role("A", "DECIDE"), role("B", "SET_THRESHOLD")));
        assertTrue(access.holds(user, Permission.DECIDE));
        assertTrue(access.holds(user, Permission.SET_THRESHOLD));
        assertFalse(access.holds(user, Permission.CLOSE));
    }

    // ------------------------------------------------------------------ helpers

    /** The same evaluation as @PreAuthorize: the bean "access" is looked up by its name. */
    private boolean evaluate(String rule) {
        StandardEvaluationContext context = new StandardEvaluationContext();
        context.setBeanResolver((ignored, name) -> "access".equals(name) ? access : null);
        return Boolean.TRUE.equals(new SpelExpressionParser().parseExpression(rule).getValue(context, Boolean.class));
    }

    private static void signInWith(String... permissions) {
        UserPrincipal user = new UserPrincipal(7L, "someone", "hash", true, true,
            List.of("ANY_ROLE"), List.of(permissions), 0, false);
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(user, null, user.getAuthorities()));
    }

    private static Role role(String code, String permission) {
        Role role = mock(Role.class);
        when(role.getCode()).thenReturn(code);
        when(role.getPermissions()).thenReturn(Set.of(permission));
        return role;
    }
}
