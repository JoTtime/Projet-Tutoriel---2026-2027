package cm.saintjean.deliberation.deliberation.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Request payload to replace the jury of an OUVERTE deliberation session. */
public record UpdateJuryRequest(
    @NotNull Long presidentId,
    @NotEmpty List<@NotNull Long> membreIds,
    @Size(max = 1000) String motif
) {
}
