package cm.saintjean.deliberation.security;

import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.service.DatabaseUserDetailsService;
import cm.saintjean.deliberation.identity.service.SessionService;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Reads "Authorization: Bearer ..." on every request. The user is reloaded from the database,
 * so a deactivated account or a role change takes effect immediately, even with a valid token.
 * A token whose version is older than the one of the user (the password changed since) is refused.
 * The sign-in session of the token must still be open (PB-07): signed out, ended by a password change,
 * or unused for too long, the token is refused and the 401 says why (SESSION_ENDED / SESSION_IDLE).
 * A user who still has the temporary password may only change it (A1): every other request
 * answers 403 PASSWORD_CHANGE_REQUIRED, whatever the client does.
 * If the token is missing or invalid the request simply stays anonymous (401 is sent later).
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    /** Request attribute holding the ClientType the token was issued to. */
    public static final String CLIENT_ATTRIBUTE = "delibero.auth.client";
    /** Request attribute holding the id (UUID) of the sign-in session of the token. */
    public static final String SESSION_ATTRIBUTE = "delibero.auth.session";
    /** Request attribute set when the token is refused because its session is over (a SessionService.Status). */
    public static final String SESSION_STATUS_ATTRIBUTE = "delibero.auth.sessionStatus";

    private static final Logger log = LoggerFactory.getLogger(JwtAuthenticationFilter.class);
    private static final String PREFIX = "Bearer ";

    /** What a user on a temporary password may still call: read the profile, change the password, sign out. */
    private static final Set<String> ALLOWED_WHILE_RESTRICTED = Set.of(
        "GET /api/v1/me", "PUT /api/v1/me/password", "POST /api/v1/auth/logout", "GET /api/v1/auth/session",
        // public "forgot password" endpoints: a stale temporary-password token in the browser must not block them
        "POST /api/v1/auth/password-reset-requests", "POST /api/v1/auth/password-reset-confirmations");

    private final JwtService jwtService;
    private final DatabaseUserDetailsService userDetailsService;
    private final JsonSecurityErrorHandler errorHandler;
    private final SessionService sessions;

    public JwtAuthenticationFilter(JwtService jwtService, DatabaseUserDetailsService userDetailsService,
                                   JsonSecurityErrorHandler errorHandler, SessionService sessions) {
        this.jwtService = jwtService;
        this.userDetailsService = userDetailsService;
        this.errorHandler = errorHandler;
        this.sessions = sessions;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.startsWith(PREFIX)
            && SecurityContextHolder.getContext().getAuthentication() == null) {
            String token = header.substring(PREFIX.length()).trim();
            try {
                Claims claims = jwtService.parse(token);
                UserPrincipal principal = userDetailsService.loadUserByUsername(claims.getSubject());
                Integer version = claims.get(JwtService.CLAIM_VERSION, Integer.class);
                if (principal.isEnabled() && principal.isAccountNonLocked()
                    && version != null && version == principal.getTokenVersion()) {
                    UUID sessionId = JwtService.sessionOf(claims);
                    SessionService.Status status = sessions.check(sessionId, principal.getId());
                    if (status != SessionService.Status.ACTIVE) {
                        request.setAttribute(SESSION_STATUS_ATTRIBUTE, status);
                        chain.doFilter(request, response);
                        return;
                    }
                    if (principal.isMustChangePassword() && !isAllowedWhileRestricted(request)) {
                        errorHandler.passwordChangeRequired(response);
                        return;
                    }
                    UsernamePasswordAuthenticationToken authentication =
                        new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());
                    authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                    request.setAttribute(CLIENT_ATTRIBUTE, clientOf(claims));
                    request.setAttribute(SESSION_ATTRIBUTE, sessionId);
                }
            } catch (JwtException | IllegalArgumentException | UsernameNotFoundException ex) {
                log.debug("Rejected bearer token: {}", ex.getMessage());
            }
        }
        chain.doFilter(request, response);
    }

    private static boolean isAllowedWhileRestricted(HttpServletRequest request) {
        return ALLOWED_WHILE_RESTRICTED.contains(request.getMethod() + " " + request.getRequestURI());
    }

    private static ClientType clientOf(Claims claims) {
        String value = claims.get(JwtService.CLAIM_CLIENT, String.class);
        try {
            return value == null ? null : ClientType.valueOf(value);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }
}
