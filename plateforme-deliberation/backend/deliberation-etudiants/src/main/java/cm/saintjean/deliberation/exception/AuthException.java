package cm.saintjean.deliberation.exception;

import org.springframework.http.HttpStatus;

/**
 * Authentication or account-state failure. Carries the HTTP status to return (401, 403, 423)
 * and, optionally, a machine-readable code the clients use to choose their message.
 */
public class AuthException extends RuntimeException {

    /** The account exists and the password is right, but an administrator deactivated it. */
    public static final String ACCOUNT_DISABLED = "ACCOUNT_DISABLED";

    /** The reset link is unknown, already used or expired ("Forgot password?"). */
    public static final String INVALID_RESET_TOKEN = "INVALID_RESET_TOKEN";

    /** The account must use the other client (web or mobile application). */
    public static final String WRONG_CLIENT = "WRONG_CLIENT";

    private final HttpStatus status;
    private final String code;

    public AuthException(HttpStatus status, String message) {
        this(status, message, null);
    }

    public AuthException(HttpStatus status, String message, String code) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }
}
