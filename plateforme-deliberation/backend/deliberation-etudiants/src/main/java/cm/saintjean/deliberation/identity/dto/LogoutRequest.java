package cm.saintjean.deliberation.identity.dto;

/**
 * Optional body of POST /auth/logout. reason: USER when the person pressed "Sign out" (default),
 * INACTIVITY when their app signed them out after the inactivity delay (PB-07).
 */
public record LogoutRequest(Reason reason) {

    public enum Reason {
        USER,
        INACTIVITY
    }
}
