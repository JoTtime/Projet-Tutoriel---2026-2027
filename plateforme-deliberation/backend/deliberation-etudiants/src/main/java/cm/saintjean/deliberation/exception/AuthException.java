package cm.saintjean.deliberation.exception;

import java.util.ArrayList;
import java.util.List;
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

    /** The account is signed in on another device: one open session per account (V12). */
    public static final String ALREADY_SIGNED_IN = "ALREADY_SIGNED_IN";

    private final HttpStatus status;
    private final String code;
    private final List<String> extra;

    public AuthException(HttpStatus status, String message) {
        this(status, message, null);
    }

    public AuthException(HttpStatus status, String message, String code) {
        this(status, message, code, List.of());
    }

    /** extra: further details sent after the code, as "name:value" (e.g. "idleMinutes:30"). */
    public AuthException(HttpStatus status, String message, String code, List<String> extra) {
        super(message);
        this.status = status;
        this.code = code;
        this.extra = List.copyOf(extra);
    }

    /** The code, then the extra details: the "details" of the error answer. */
    public List<String> details() {
        if (code == null) {
            return extra;
        }
        List<String> all = new ArrayList<>(extra.size() + 1);
        all.add(code);
        all.addAll(extra);
        return all;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }
}
