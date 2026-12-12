package cm.saintjean.deliberation.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.service.DatabaseUserDetailsService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;

/** What the filter lets through: token version (revocation) and the restricted session of a temporary password (A1). */
class JwtAuthenticationFilterTest {

    private static final String SECRET = "unit-test-secret-0123456789-abcdefghijklmnop";

    private final JwtService jwt = new JwtService(SECRET, 8, 12);
    private DatabaseUserDetailsService details;
    private JwtAuthenticationFilter filter;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.clearContext();
        details = mock(DatabaseUserDetailsService.class);
        filter = new JwtAuthenticationFilter(jwt, details, new JsonSecurityErrorHandler(new ObjectMapper().findAndRegisterModules()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private UserPrincipal principal(int version, boolean mustChange) {
        return new UserPrincipal(7L, "admin", "hash", true, true, List.of("ADMIN"), Set.of("MANAGE_USERS"),
            version, mustChange);
    }

    private MockHttpServletResponse call(String method, String uri, String token) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest(method, uri);
        request.setRequestURI(uri);
        request.addHeader("Authorization", "Bearer " + token);
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, new MockFilterChain());
        return response;
    }

    @Test
    void normalTokenAuthenticatesTheRequest() throws Exception {
        UserPrincipal user = principal(0, false);
        when(details.loadUserByUsername("admin")).thenReturn(user);

        MockHttpServletResponse response = call("GET", "/api/v1/users", jwt.generate(user, ClientType.WEB));

        assertEquals(200, response.getStatus());
        assertNotNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void temporaryPasswordSessionIsRefusedEverywhereExceptChangingThePassword() throws Exception {
        UserPrincipal user = principal(0, true);
        when(details.loadUserByUsername("admin")).thenReturn(user);
        String token = jwt.generate(user, ClientType.WEB);

        MockHttpServletResponse blocked = call("GET", "/api/v1/users", token);
        assertEquals(403, blocked.getStatus());
        assertTrue(blocked.getContentAsString().contains(JsonSecurityErrorHandler.PASSWORD_CHANGE_REQUIRED));
        assertNull(SecurityContextHolder.getContext().getAuthentication());

        assertEquals(200, call("PUT", "/api/v1/me/password", token).getStatus());
        assertNotNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void temporaryPasswordSessionCanStillReadItsProfile() throws Exception {
        UserPrincipal user = principal(0, true);
        when(details.loadUserByUsername("admin")).thenReturn(user);
        assertEquals(200, call("GET", "/api/v1/me", jwt.generate(user, ClientType.WEB)).getStatus());
        assertNotNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void tokenIssuedBeforeAPasswordChangeIsNoLongerAccepted() throws Exception {
        String oldToken = jwt.generate(principal(0, false), ClientType.WEB);
        when(details.loadUserByUsername("admin")).thenReturn(principal(1, false));   // password changed since

        call("GET", "/api/v1/users", oldToken);

        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }
}
