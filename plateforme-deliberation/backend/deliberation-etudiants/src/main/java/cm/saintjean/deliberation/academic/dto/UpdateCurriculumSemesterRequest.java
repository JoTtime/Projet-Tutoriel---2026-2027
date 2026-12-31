package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Request to rename a curriculum semester (S1 to S10). Its number and level cannot change. */
public record UpdateCurriculumSemesterRequest(
    @NotBlank @Size(max = 50) String libelle
) {
}
