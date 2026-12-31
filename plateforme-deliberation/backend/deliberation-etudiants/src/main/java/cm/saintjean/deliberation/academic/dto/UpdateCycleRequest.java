package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Request to change the code and label of a cycle. The code only changes while the cycle is unused. */
public record UpdateCycleRequest(
    @NotBlank
    @Size(max = 20)
    @Pattern(regexp = "^[A-Za-z0-9_-]+$", message = "code may only contain letters, digits, '-' and '_'")
    String code,
    @NotBlank @Size(max = 100) String libelle
) {
}
