package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Request to create a programme (filière) inside an affiliated school. */
public record CreateProgrammeRequest(
    @NotNull Long ecoleId,
    @NotBlank @Size(max = 150) String libelle
) {
}
