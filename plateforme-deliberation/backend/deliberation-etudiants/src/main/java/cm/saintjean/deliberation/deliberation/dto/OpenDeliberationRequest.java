package cm.saintjean.deliberation.deliberation.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Request payload to open a deliberation session for a cohort and appoint its jury (PB-28, A13). */
public record OpenDeliberationRequest(
    @NotNull Long anneeAcademiqueId,
    @NotNull Long classeId,
    @NotNull Long presidentId,
    @NotEmpty List<@NotNull Long> membreIds,
    @Size(max = 1000) String motif
) {
}
