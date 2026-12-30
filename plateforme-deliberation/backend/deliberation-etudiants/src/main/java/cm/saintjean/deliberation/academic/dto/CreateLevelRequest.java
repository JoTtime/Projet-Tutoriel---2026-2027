package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Request to create a configurable academic level within a school. */
public record CreateLevelRequest(
    @NotNull Long ecoleId,
    @Min(1) int numero,
    @NotBlank @Size(max = 100) String libelle
) {
}
