package cm.saintjean.deliberation.security;

import cm.saintjean.deliberation.exception.ApiError;
import cm.saintjean.deliberation.identity.service.SessionService;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;

/** 401 (no or invalid token) and 403 (role not allowed) answered by the security filters, in the API error format. */
@Component
public class JsonSecurityErrorHandler implements AuthenticationEntryPoint, AccessDeniedHandler {

    /** Code carried in "details" when the user must replace the temporary password first. */
    public static final String PASSWORD_CHANGE_REQUIRED = "PASSWORD_CHANGE_REQUIRED";
    /** Code carried in "details" when the session of the token was signed out, replaced or is past its end. */
    public static final String SESSION_ENDED = "SESSION_ENDED";
    /** Code carried in "details" when the session ended after a period without activity. */
    public static final String SESSION_IDLE = "SESSION_IDLE";

    private final ObjectMapper objectMapper;

    public JsonSecurityErrorHandler(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response,
                         AuthenticationException exception) throws IOException {
        Object session = request.getAttribute(JwtAuthenticationFilter.SESSION_STATUS_ATTRIBUTE);
        if (session == SessionService.Status.IDLE) {
            write(response, HttpStatus.UNAUTHORIZED, "Your session ended after a period of inactivity. Sign in again",
                List.of(SESSION_IDLE));
        } else if (session == SessionService.Status.ENDED) {
            write(response, HttpStatus.UNAUTHORIZED, "Your session has ended. Sign in again", List.of(SESSION_ENDED));
        } else {
            write(response, HttpStatus.UNAUTHORIZED, "Authentication required: send a valid Bearer token", List.of());
        }
    }

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response,
                       AccessDeniedException exception) throws IOException {
        write(response, HttpStatus.FORBIDDEN, "Access denied: your role does not allow this action", List.of());
    }

    /** The session of a user on a temporary password is restricted to "change password" (A1). */
    public void passwordChangeRequired(HttpServletResponse response) throws IOException {
        write(response, HttpStatus.FORBIDDEN,
            "You must change your temporary password before using the platform", List.of(PASSWORD_CHANGE_REQUIRED));
    }

    private void write(HttpServletResponse response, HttpStatus status, String message,
                       List<String> details) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        ApiError body = new ApiError(Instant.now(), status.value(), status.getReasonPhrase(), message, details);
        objectMapper.writeValue(response.getOutputStream(), body);
    }
}
