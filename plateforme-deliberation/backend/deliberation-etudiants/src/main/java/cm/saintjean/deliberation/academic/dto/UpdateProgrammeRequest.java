package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Request to rename a programme (filière) inside its school. */
public record UpdateProgrammeRequest(
    @NotBlank @Size(max = 150) String libelle
) {
}
