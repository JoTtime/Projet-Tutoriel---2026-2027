package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import cm.saintjean.deliberation.identity.dto.Workspace;
import cm.saintjean.deliberation.identity.entity.ClientType;
import java.util.List;
import org.junit.jupiter.api.Test;

/** A user gets the workspaces of ALL the roles held (A1), with real client routes (item 12). */
class WorkspaceResolverTest {

    @Test
    void oneWorkspacePerRoleInPriorityOrder() {
        List<Workspace> workspaces = WorkspaceResolver.of(List.of("AUDITEUR", "ADMIN"), ClientType.WEB);
        assertEquals(List.of("ADMIN", "AUDITEUR"), workspaces.stream().map(Workspace::role).toList());
        assertEquals("/administration", workspaces.get(0).dashboardPath());
        assertEquals("/audit", workspaces.get(1).dashboardPath());
        assertTrue(workspaces.stream().allMatch(Workspace::current));
    }

    @Test
    void rolesOfTheOtherClientAreListedButNotCurrent() {
        List<Workspace> workspaces = WorkspaceResolver.of(List.of("ADMIN", "JURY"), ClientType.WEB);
        assertEquals(2, workspaces.size());
        Workspace jury = workspaces.stream().filter(w -> w.role().equals("JURY")).findFirst().orElseThrow();
        assertEquals("MOBILE", jury.client());
        assertEquals("/tabs/home", jury.dashboardPath());
        assertFalse(jury.current());
    }
}
