package cm.saintjean.deliberation.identity.dto;

import java.util.List;

/**
 * One workspace of the user: what a role gives access to (A1). A user with several roles gets one
 * workspace per role. current is true for the workspaces that belong to the client the user is signed in on.
 */
public record Workspace(
    String role,
    String client,
    String dashboardPath,
    List<String> menu,
    boolean current) {
}
