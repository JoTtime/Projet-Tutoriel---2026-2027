package cm.saintjean.deliberation.identity.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * What a user may change on their own profile: first and last name only. The e-mail is the sign-in identifier and
 * the target of the temporary passwords, so it is changed by an administrator only (design 6.4.5), as are the
 * login, the roles and the schools. A client that still sends an "email" field is ignored, not rejected.
 */
public record UpdateProfileRequest(
    @NotBlank(message = "nom is required")
    @Size(max = 100, message = "nom is too long (100 maximum)")
    String nom,

    @NotBlank(message = "prenom is required")
    @Size(max = 100, message = "prenom is too long (100 maximum)")
    String prenom) {
}
