package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Request to create a cohort (class group) linked to a cycle, programme, level and optional specialisation. */
public record CreateCohortRequest(
    @NotBlank @Size(max = 100) String libelle,
    @NotNull Long cycleId,
    @NotNull Long filiereId,
    Long specialiteId,
    @Min(1) int niveau
) {
}
