package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Request to rename an academic cycle (PB-64). */
public record UpdateCycleRequest(
    @NotBlank @Size(max = 100) String libelle) {
}
