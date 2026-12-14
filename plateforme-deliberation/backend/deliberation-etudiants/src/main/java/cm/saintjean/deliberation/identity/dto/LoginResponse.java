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
    boolean mustChangePassword,
    /** The workspaces of ALL the roles of the user (A1). dashboardPath and menu are those of the main role on this client. */
    List<Workspace> workspaces,
    /** Minutes without activity after which the app signs the person out (PB-07), in seconds. */
    long idleTimeoutSeconds) {
}
