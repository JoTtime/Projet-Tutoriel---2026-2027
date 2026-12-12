package cm.saintjean.deliberation.identity.dto;

import cm.saintjean.deliberation.identity.entity.ClientType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/** client: WEB for the Angular web client, MOBILE for the Delibero Android application (A1, NFR-11). */
public record LoginRequest(
    @NotBlank(message = "login is required") String login,
    @NotBlank(message = "password is required") String password,
    @NotNull(message = "client is required (WEB or MOBILE)") ClientType client) {
}
