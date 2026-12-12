package cm.saintjean.deliberation.identity.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Set;

public record CreateUserRequest(
    /** Optional: when absent, the e-mail address is the login (people sign in with their e-mail). */
    @Size(min = 3, max = 60, message = "login must contain 3 to 60 characters")
    @Pattern(regexp = "^[A-Za-z0-9._@-]+$", message = "login may only contain letters, digits and . _ @ -")
    String login,

    @NotBlank(message = "nom is required")
    @Size(max = 100, message = "nom is too long (100 maximum)")
    String nom,

    @NotBlank(message = "prenom is required")
    @Size(max = 100, message = "prenom is too long (100 maximum)")
    String prenom,

    /** Required: the account is opened with a temporary password sent to this address (A3). */
    @NotBlank(message = "email is required")
    @Email(message = "email is not valid")
    @Size(max = 150, message = "email is too long (150 maximum)")
    String email,

    /** Exactly one role per account (checked again by the service). */
    @NotEmpty(message = "a role is required")
    @Size(max = 1, message = "a user has exactly one role")
    Set<String> roles,

    /** School code: SJI or SJM, one of the schools of the administrator (A3). The service enforces exactly one school (the single Administrator account holds both). */
    @NotEmpty(message = "a school is required")
    Set<String> ecoles) {
}
