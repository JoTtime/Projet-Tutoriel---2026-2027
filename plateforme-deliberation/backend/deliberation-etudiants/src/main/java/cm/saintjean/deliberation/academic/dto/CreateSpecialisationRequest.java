package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Request to create a specialisation (spécialité) within a programme. */
public record CreateSpecialisationRequest(
    @NotNull Long filiereId,
    @NotBlank @Size(max = 150) String libelle
) {
}
