package cm.saintjean.deliberation.identity.dto;

/** Result of a password reset by an administrator. The new temporary password is only e-mailed, never returned. */
public record TemporaryPasswordResponse(Long userId, String login, boolean emailSent) {
}
