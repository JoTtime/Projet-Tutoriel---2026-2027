package cm.saintjean.deliberation.identity.dto;

import cm.saintjean.deliberation.identity.entity.ClientType;
import java.time.Instant;

/**
 * The current sign-in session (GET /auth/session). Calling it also counts as activity: the apps call it
 * while the person uses them, so a session stays open as long as someone is working.
 */
public record SessionResponse(
    ClientType client,
    Instant createdAt,
    Instant lastActivityAt,
    Instant expiresAt,
    long idleTimeoutSeconds) {
}
