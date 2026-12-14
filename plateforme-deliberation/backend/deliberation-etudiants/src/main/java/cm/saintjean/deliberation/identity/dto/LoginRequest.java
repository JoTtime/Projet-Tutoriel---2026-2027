package cm.saintjean.deliberation.identity.dto;

import cm.saintjean.deliberation.identity.entity.ClientType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * client: WEB for the Angular web client, MOBILE for the Delibero Android application (A1, NFR-11).
 * deviceId: random id the app keeps on the device (one open session per account, V12); optional.
 */
public record LoginRequest(
    @NotBlank(message = "login is required") String login,
    @NotBlank(message = "password is required") String password,
    @NotNull(message = "client is required (WEB or MOBILE)") ClientType client,
    @Size(max = 64, message = "deviceId is at most 64 characters") String deviceId) {

    public LoginRequest(String login, String password, ClientType client) {
        this(login, password, client, null);
    }
}
