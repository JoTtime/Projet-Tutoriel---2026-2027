package cm.saintjean.deliberation.identity.dto;

/**
 * The created user and whether the temporary password was e-mailed to the user. The password itself
 * is never returned: the Administrator never sees it (A3). When emailSent is false, the Administrator
 * corrects the address if needed and uses "reset password" to send a new one.
 */
public record UserCreatedResponse(UserResponse user, boolean emailSent) {
}
