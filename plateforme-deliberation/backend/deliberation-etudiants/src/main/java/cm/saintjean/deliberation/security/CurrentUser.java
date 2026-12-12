package cm.saintjean.deliberation.security;

import cm.saintjean.deliberation.exception.AuthException;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/** Access to the user of the current request from anywhere in the code. */
public final class CurrentUser {

    private CurrentUser() {
    }

    public static Optional<UserPrincipal> get() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
            return Optional.of(principal);
        }
        return Optional.empty();
    }

    public static UserPrincipal require() {
        return get().orElseThrow(() -> new AuthException(HttpStatus.UNAUTHORIZED, "Authentication required"));
    }

    public static Long idOrNull() {
        return get().map(UserPrincipal::getId).orElse(null);
    }
}
