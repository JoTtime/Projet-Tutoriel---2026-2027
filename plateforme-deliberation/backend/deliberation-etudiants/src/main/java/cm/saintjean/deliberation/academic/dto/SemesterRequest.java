package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/** A semester inside the update of its year. Both dates, or none. */
public record SemesterRequest(
    @NotNull(message = "rang is required")
    @Min(value = 1, message = "rang is 1 or 2")
    @Max(value = 2, message = "rang is 1 or 2")
    Integer rang,

    @NotBlank(message = "libelle is required")
    @Size(max = 50, message = "libelle is too long (50 maximum)")
    String libelle,

    LocalDate dateDebut,

    LocalDate dateFin) {
}
