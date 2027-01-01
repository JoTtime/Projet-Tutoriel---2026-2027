package cm.saintjean.deliberation.identity.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.Set;

/** Admin update of a user. The login only changes when it was the e-mail address and the e-mail changes. */
public record UpdateUserRequest(
    @NotBlank(message = "nom is required")
    @Size(max = 100, message = "nom is too long (100 maximum)")
    String nom,

    @NotBlank(message = "prenom is required")
    @Size(max = 100, message = "prenom is too long (100 maximum)")
    String prenom,

    @NotBlank(message = "email is required")
    @Email(message = "email is not valid")
    @Size(max = 150, message = "email is too long (150 maximum)")
    String email,

    /** At least one active role usable in the assigned schools (PB-04). */
    @NotEmpty(message = "a role is required")
    Set<String> roles,

    /** Codes of one or more schools of the administrator (PB-04, A3). */
    @NotEmpty(message = "a school is required")
    Set<String> ecoles) {
}
