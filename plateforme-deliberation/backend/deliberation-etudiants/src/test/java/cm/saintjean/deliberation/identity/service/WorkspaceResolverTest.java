package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.identity.dto.Workspace;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.Role;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

/**
 * A user gets the workspaces of ALL the roles held (A1), with real client routes (item 12). The role names below
 * are invented on purpose: what a role opens is data, not code (PB-02).
 */
class WorkspaceResolverTest {

    private final Role control = role("CONTROL", ClientType.WEB, "/audit", 50);
    private final Role direction = role("DIRECTION", ClientType.WEB, "/administration", 10);
    private final Role panel = role("PANEL", ClientType.MOBILE, "/tabs/home", 30);

    @Test
    void oneWorkspacePerRoleInPriorityOrder() {
        List<Workspace> workspaces = WorkspaceResolver.of(List.of(control, direction), ClientType.WEB);
        assertEquals(List.of("DIRECTION", "CONTROL"), workspaces.stream().map(Workspace::role).toList());
        assertEquals("/administration", workspaces.get(0).dashboardPath());
        assertEquals("/audit", workspaces.get(1).dashboardPath());
        assertTrue(workspaces.stream().allMatch(Workspace::current));
    }

    @Test
    void rolesOfTheOtherClientAreListedButNotCurrent() {
        List<Workspace> workspaces = WorkspaceResolver.of(List.of(direction, panel), ClientType.WEB);
        assertEquals(2, workspaces.size());
        Workspace mobile = workspaces.stream().filter(w -> w.role().equals("PANEL")).findFirst().orElseThrow();
        assertEquals("MOBILE", mobile.client());
        assertEquals("/tabs/home", mobile.dashboardPath());
        assertFalse(mobile.current());
    }

    @Test
    void theFirstRoleOfTheApplicationUsedDecidesTheHomePage() {
        List<Role> roles = List.of(control, panel, direction);
        assertEquals("DIRECTION", WorkspaceResolver.primary(roles, ClientType.WEB).orElseThrow().getCode());
        assertEquals("PANEL", WorkspaceResolver.primary(roles, ClientType.MOBILE).orElseThrow().getCode());
        assertEquals("DIRECTION", WorkspaceResolver.primary(roles).orElseThrow().getCode());
        assertTrue(WorkspaceResolver.primary(List.of(control), ClientType.MOBILE).isEmpty());
    }

    @Test
    void theAllowedApplicationsAreThoseOfAllTheRoles() {
        assertEquals(Set.of(ClientType.WEB), WorkspaceResolver.allowedClients(List.of(control, direction)));
        assertEquals(Set.of(ClientType.WEB, ClientType.MOBILE), WorkspaceResolver.allowedClients(List.of(control, panel)));
        assertTrue(WorkspaceResolver.allowedClients(List.of()).isEmpty());
    }

    private static Role role(String code, ClientType client, String page, int priority) {
        Role role = mock(Role.class);
        when(role.getCode()).thenReturn(code);
        when(role.getClient()).thenReturn(client);
        when(role.getPageAccueil()).thenReturn(page);
        when(role.getMenu()).thenReturn(List.of("one", "two"));
        when(role.getPriorite()).thenReturn(priority);
        return role;
    }
}
