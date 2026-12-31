package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Request to create a cycle (for example LICENCE, MASTER, INGENIEUR) inside an affiliated school. */
public record CreateCycleRequest(
    @NotNull Long ecoleId,
    @NotBlank
    @Size(max = 20)
    @Pattern(regexp = "^[A-Za-z0-9_-]+$", message = "code may only contain letters, digits, '-' and '_'")
    String code,
    @NotBlank @Size(max = 100) String libelle
) {
}
