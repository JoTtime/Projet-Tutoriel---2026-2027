package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Request to create an academic cycle within a school (PB-64). */
public record CreateCycleRequest(
    @NotNull Long ecoleId,
    @NotBlank @Size(max = 100) String libelle) {
}
