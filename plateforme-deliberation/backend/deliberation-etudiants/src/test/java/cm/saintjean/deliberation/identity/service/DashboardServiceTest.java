package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.identity.dto.DashboardResponse;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.repository.RoleRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.security.AccessControlService;
import cm.saintjean.deliberation.security.UserPrincipal;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

/** PB-02: the dashboard follows the permissions and the data of the roles, not their names. */
class DashboardServiceTest {

    private DashboardService service;

    @BeforeEach
    void setUp() {
        List<Role> all = List.of(role("SCOLARITE", "/academic", 40), role("DIRECTION", "/administration", 10));
        RoleRepository roles = mock(RoleRepository.class);
        when(roles.findAll()).thenReturn(all);
        UtilisateurRepository users = mock(UtilisateurRepository.class);
        when(users.countByRoleInSchools(eq("SCOLARITE"), any())).thenReturn(3L);
        AdminScope scope = mock(AdminScope.class);
        when(scope.schoolIds()).thenReturn(Set.of(1L));
        when(scope.schools()).thenReturn(Set.of());
        service = new DashboardService(users, roles, scope, new AccessControlService());
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void whoeverManagesUsersGetsTheFiguresOfEveryRole() {
        signIn("DIRECTION", "MANAGE_USERS");
        DashboardResponse dashboard = service.forCurrentUser(ClientType.WEB);
        assertEquals("/administration", dashboard.dashboardPath());
        assertEquals(Map.of("DIRECTION", 0L, "SCOLARITE", 3L), dashboard.stats().get("usersPerRole"));
    }

    @Test
    void withoutThatPermissionThereAreNoFigures() {
        signIn("SCOLARITE", "IMPORT_MARKS");
        DashboardResponse dashboard = service.forCurrentUser(ClientType.WEB);
        assertEquals("/academic", dashboard.dashboardPath());
        assertTrue(dashboard.stats().isEmpty());
    }

    private static void signIn(String role, String permission) {
        UserPrincipal user = new UserPrincipal(7L, "someone", "hash", true, true,
            List.of(role), List.of(permission), 0, false);
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(user, null, user.getAuthorities()));
    }

    private static Role role(String code, String page, int priority) {
        Role role = mock(Role.class);
        when(role.getCode()).thenReturn(code);
        when(role.getClient()).thenReturn(ClientType.WEB);
        when(role.getPageAccueil()).thenReturn(page);
        when(role.getMenu()).thenReturn(List.of());
        when(role.getPriorite()).thenReturn(priority);
        return role;
    }
}
