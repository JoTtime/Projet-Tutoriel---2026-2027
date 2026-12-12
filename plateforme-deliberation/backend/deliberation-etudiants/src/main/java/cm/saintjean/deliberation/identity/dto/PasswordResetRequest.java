package cm.saintjean.deliberation.identity.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** "Forgot password?": the e-mail address of the account. */
public record PasswordResetRequest(
    @NotBlank(message = "email is required") @Size(max = 254, message = "email is too long") String email) {
}
