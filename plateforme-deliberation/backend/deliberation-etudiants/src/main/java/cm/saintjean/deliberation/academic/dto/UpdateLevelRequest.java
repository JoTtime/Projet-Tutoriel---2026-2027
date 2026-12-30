package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Request to update a configurable academic level within its school. */
public record UpdateLevelRequest(
    @Min(1) int numero,
    @NotBlank @Size(max = 100) String libelle
) {
}
