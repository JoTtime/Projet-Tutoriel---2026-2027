package cm.saintjean.deliberation.identity.dto;

import jakarta.validation.constraints.NotNull;

public record UpdateStatusRequest(@NotNull(message = "actif is required") Boolean actif) {
}
