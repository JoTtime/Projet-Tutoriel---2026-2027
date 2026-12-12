package cm.saintjean.deliberation.identity.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** The token received by e-mail and the new password chosen by the person. */
public record PasswordResetConfirmation(
    @NotBlank(message = "token is required") @Size(max = 200, message = "token is too long") String token,
    @NotBlank(message = "newPassword is required") @Size(max = 200, message = "newPassword is too long") String newPassword) {
}
