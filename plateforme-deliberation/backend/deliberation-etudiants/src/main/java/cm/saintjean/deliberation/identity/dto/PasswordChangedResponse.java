package cm.saintjean.deliberation.identity.dto;

/**
 * Answer to a password change. Changing the password revokes every token issued before, so the
 * answer carries a new one for the current client, which must replace the old one.
 */
public record PasswordChangedResponse(String accessToken, String tokenType, long expiresInSeconds,
                                      long idleTimeoutSeconds) {
}
