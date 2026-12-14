package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/** New academic year. Its two semesters are created with it. */
public record CreateAcademicYearRequest(
    /** "2026-2027": the second year is the first plus one (checked again by the service). */
    @NotBlank(message = "libelle is required")
    @Pattern(regexp = "^\\s*\\d{4}-\\d{4}\\s*$", message = "libelle must look like 2026-2027")
    String libelle,

    /** Falls in the first year of the label. */
    @NotNull(message = "dateDebut is required")
    LocalDate dateDebut,

    /** Falls in the second year of the label, after dateDebut. */
    @NotNull(message = "dateFin is required")
    LocalDate dateFin,

    /** Optional reason, saved in the audit log. */
    @Size(max = 1000, message = "motif is too long (1000 maximum)")
    String motif) {
}
