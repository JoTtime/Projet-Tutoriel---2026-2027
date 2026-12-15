package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;

/**
 * Edit of a planned or open year, with its semesters in the same request. The reason is required when the year
 * is open, and saved in the audit log.
 */
public record UpdateAcademicYearRequest(
    @NotBlank(message = "libelle is required")
    @Pattern(regexp = "^\\s*\\d{4}-\\d{4}\\s*$", message = "libelle must look like 2026-2027")
    String libelle,

    @NotNull(message = "dateDebut is required")
    LocalDate dateDebut,

    @NotNull(message = "dateFin is required")
    LocalDate dateFin,

    /** Optional: the semesters to change (rank 1 and/or 2). Absent semesters stay as they are. */
    @Size(max = 2, message = "a year has two semesters")
    List<@Valid SemesterRequest> semestres,

    @Size(max = 1000, message = "motif is too long (1000 maximum)")
    String motif) {
}
