package cm.saintjean.deliberation.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import cm.saintjean.deliberation.identity.entity.ClientType;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.GrantedAuthority;

class JwtServiceTest {

    private static final String SECRET = "unit-test-secret-0123456789-abcdefghijklmnop";
    private static final UUID SESSION = UUID.randomUUID();

    private final UserPrincipal admin = new UserPrincipal(7L, "admin", "hash", true, true,
        List.of("ADMIN"), Set.of("MANAGE_USERS"), 3, false);

    @Test
    void tokenRoundTripCarriesClientAndVersion() {
        JwtService service = new JwtService(SECRET, 8, 12);
        Claims claims = service.parse(service.generate(admin, ClientType.WEB, SESSION));
        assertEquals("admin", claims.getSubject());
        assertEquals("WEB", claims.get(JwtService.CLAIM_CLIENT, String.class));
        assertEquals(3, claims.get(JwtService.CLAIM_VERSION, Integer.class));
        assertEquals(SESSION, JwtService.sessionOf(claims));
    }

    @Test
    void sessionLastsEightHoursOnTheWebAndTwelveOnMobile() {
        JwtService service = new JwtService(SECRET, 8, 12);
        assertEquals(8 * 3600, service.getExpiresInSeconds(ClientType.WEB));
        assertEquals(12 * 3600, service.getExpiresInSeconds(ClientType.MOBILE));

        Claims web = service.parse(service.generate(admin, ClientType.WEB, SESSION));
        Claims mobile = service.parse(service.generate(admin, ClientType.MOBILE, SESSION));
        long webSeconds = (web.getExpiration().getTime() - web.getIssuedAt().getTime()) / 1000;
        long mobileSeconds = (mobile.getExpiration().getTime() - mobile.getIssuedAt().getTime()) / 1000;
        assertEquals(8 * 3600, webSeconds);
        assertEquals(12 * 3600, mobileSeconds);
    }

    @Test
    void tokenSignedWithAnotherSecretIsRejected() {
        String token = new JwtService(SECRET, 8, 12).generate(admin, ClientType.WEB, SESSION);
        JwtService other = new JwtService("another-secret-0123456789-abcdefghijklmnopqrstu", 8, 12);
        assertThrows(JwtException.class, () -> other.parse(token));
    }

    @Test
    void shortSecretIsRefused() {
        assertThrows(IllegalStateException.class, () -> new JwtService("too-short", 8, 12));
    }

    @Test
    void juryChairAlsoHoldsTheJuryRoleAndItsPermissions() {
        UserPrincipal chair = new UserPrincipal(9L, "chair", "hash", true, true,
            List.of("PRESIDENT"), Set.of("DECIDE", "CLOSE"), 0, false);
        List<String> authorities = chair.getAuthorities().stream().map(GrantedAuthority::getAuthority).toList();
        assertTrue(authorities.contains("ROLE_PRESIDENT"));
        assertTrue(authorities.contains("ROLE_JURY"));
        assertTrue(authorities.contains("CLOSE"));
    }
}
