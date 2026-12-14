package cm.saintjean.deliberation.identity.controller;

import cm.saintjean.deliberation.identity.dto.LoginRequest;
import cm.saintjean.deliberation.identity.dto.LoginResponse;
import cm.saintjean.deliberation.identity.dto.LogoutRequest;
import cm.saintjean.deliberation.identity.dto.PasswordResetConfirmation;
import cm.saintjean.deliberation.identity.dto.PasswordResetRequest;
import cm.saintjean.deliberation.identity.dto.SessionResponse;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.service.AuthService;
import cm.saintjean.deliberation.identity.service.PasswordResetService;
import cm.saintjean.deliberation.security.JwtAuthenticationFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Authentication")
public class AuthController {

    private final AuthService authService;
    private final PasswordResetService passwordResetService;

    public AuthController(AuthService authService, PasswordResetService passwordResetService) {
        this.authService = authService;
        this.passwordResetService = passwordResetService;
    }

    @Operation(summary = "Log in",
        description = "Returns a Bearer token, the user, the dashboard path to redirect to and the role menu.")
    @SecurityRequirements
    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @Operation(summary = "Forgot password: request a reset link",
        description = "Sends a single-use reset link by e-mail when the address belongs to an active account. "
            + "Always answers 202, whether the address exists or not (no account enumeration).")
    @SecurityRequirements
    @PostMapping("/password-reset-requests")
    public ResponseEntity<Void> requestPasswordReset(@Valid @RequestBody PasswordResetRequest request) {
        passwordResetService.request(request.email());
        return ResponseEntity.accepted().build();
    }

    @Operation(summary = "Forgot password: choose a new password",
        description = "Takes the token of the e-mailed link and the new password. 204 on success: all earlier sessions are "
            + "revoked and the person signs in again. 400 with details [INVALID_RESET_TOKEN] when the link is unknown, "
            + "used or expired; 400 when the password does not meet the policy (the link stays valid).")
    @SecurityRequirements
    @PostMapping("/password-reset-confirmations")
    public ResponseEntity<Void> confirmPasswordReset(@Valid @RequestBody PasswordResetConfirmation request) {
        passwordResetService.confirm(request.token(), request.newPassword());
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Log out",
        description = "Ends the session of the token on the server (PB-07): the token is refused afterwards, even before it "
            + "expires. Optional body {\"reason\": \"INACTIVITY\"} when the app signs the person out after the inactivity "
            + "delay; the audit trail then records SESSION_TIMEOUT instead of LOGOUT.")
    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
        @RequestAttribute(name = JwtAuthenticationFilter.SESSION_ATTRIBUTE, required = false) UUID sessionId,
        @RequestAttribute(name = JwtAuthenticationFilter.CLIENT_ATTRIBUTE, required = false) ClientType client,
        @RequestBody(required = false) LogoutRequest request) {
        authService.logout(sessionId, client, request != null ? request.reason() : null);
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Current session",
        description = "When the session started, its last activity, its end and the inactivity delay. Like every request, "
            + "it counts as activity: the apps call it while the person works, so the session stays open. 401 with details "
            + "[SESSION_IDLE] or [SESSION_ENDED] once the session is over.")
    @GetMapping("/session")
    public SessionResponse session(
        @RequestAttribute(name = JwtAuthenticationFilter.SESSION_ATTRIBUTE, required = false) UUID sessionId) {
        return authService.currentSession(sessionId);
    }
}
