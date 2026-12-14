package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/** Edit of one semester. Both dates, or none. The reason is required when the year is open. */
public record UpdateSemesterRequest(
    @NotBlank(message = "libelle is required")
    @Size(max = 50, message = "libelle is too long (50 maximum)")
    String libelle,

    LocalDate dateDebut,

    LocalDate dateFin,

    @Size(max = 1000, message = "motif is too long (1000 maximum)")
    String motif) {
}
