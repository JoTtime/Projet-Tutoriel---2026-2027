package cm.saintjean.deliberation.identity.dto;

import java.util.List;
import java.util.Map;

/** Content of the dashboard of the connected user: main role on the current client, workspaces of all roles. */
public record DashboardResponse(
    String role,
    List<String> allRoles,
    String dashboardPath,
    List<String> menu,
    Map<String, Object> stats,
    List<Workspace> workspaces) {
}
