package cm.saintjean.deliberation.identity.dto;

import java.util.List;

/**
 * Answer to a successful login. The client stores accessToken and sends it as
 * "Authorization: Bearer ..." then navigates to dashboardPath. If mustChangePassword is true,
 * the client should first send the user to the change-password screen.
 */
public record LoginResponse(
    String accessToken,
    String tokenType,
    long expiresInSeconds,
    UserResponse user,
    String dashboardPath,
    List<String> menu,
    /** Name of the main role on this client, as the school wrote it. */
    String roleLabel,
    /** What the user may do: the app shows the menus and pages from this list, never from the name of a role (PB-63). */
    List<String> permissions,
    boolean mustChangePassword,
    /** The workspaces of ALL the roles of the user (A1). dashboardPath and menu are those of the main role on this client. */
    List<Workspace> workspaces,
    /** Minutes without activity after which the app signs the person out (PB-07), in seconds. */
    long idleTimeoutSeconds) {
}
