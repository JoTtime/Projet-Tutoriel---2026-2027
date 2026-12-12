package cm.saintjean.deliberation.exception;

/** Thrown when a business rule is violated (for example a closed deliberation). */
public class BusinessException extends RuntimeException {

    public BusinessException(String message) {
        super(message);
    }
}
