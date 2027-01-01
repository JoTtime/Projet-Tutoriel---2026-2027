package cm.saintjean.deliberation.academic.dto;

import cm.saintjean.deliberation.academic.entity.SchoolColor;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Request to edit a school's settings (PB-64). */
public record UpdateSchoolRequest(
    @NotBlank(message = "The code of the school is required")
    @Size(max = 20, message = "The code of the school has 10 characters at most")
    String code,

    @NotBlank(message = "The name of the school is required")
    @Size(max = 150, message = "The name of the school has 150 characters at most")
    String libelle,

    SchoolColor couleur,

    @Size(max = 120, message = "The e-mail domain has 100 characters at most")
    String domaineEmail,

    @Size(max = 150, message = "The contact e-mail has 150 characters at most")
    String email,

    @Size(max = 30, message = "The telephone has 30 characters at most")
    String telephone,

    @Size(max = 200, message = "The address has 200 characters at most")
    String adresse) {
}
