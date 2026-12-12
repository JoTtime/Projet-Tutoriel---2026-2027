package cm.saintjean.deliberation.exception;

import java.time.Instant;
import java.util.List;

/** Error body returned by the API. */
public record ApiError(Instant timestamp, int status, String error, String message, List<String> details) {
}
