package cm.saintjean.deliberation.exception;

/** Thrown when the request conflicts with existing data, for example a duplicate login (HTTP 409). */
public class ConflictException extends RuntimeException {

    public ConflictException(String message) {
        super(message);
    }
}
