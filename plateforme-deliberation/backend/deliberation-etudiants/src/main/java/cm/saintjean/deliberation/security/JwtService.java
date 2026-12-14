package cm.saintjean.deliberation.security;

import cm.saintjean.deliberation.identity.entity.ClientType;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Creates and verifies the signed login tokens (JWT, HS256). The lifetime depends on the client
 * (design A1): 8 hours on the web by default, 12 hours on the mobile application. A token carries
 * the client it was issued to ("cli"), the token version of the user ("ver": a password change
 * raises the version, which revokes the tokens issued before) and its sign-in session ("sid", PB-07):
 * the token is accepted only while that session is open on the server.
 */
@Service
public class JwtService {

    public static final String CLAIM_CLIENT = "cli";
    public static final String CLAIM_VERSION = "ver";
    public static final String CLAIM_SESSION = "sid";

    private final SecretKey key;
    private final Duration webLifetime;
    private final Duration mobileLifetime;

    public JwtService(@Value("${app.jwt.secret}") String secret,
                      @Value("${app.security.session-hours-web:8}") long webHours,
                      @Value("${app.security.session-hours-mobile:12}") long mobileHours) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) {
            throw new IllegalStateException("app.jwt.secret must contain at least 32 characters (set JWT_SECRET)");
        }
        this.key = Keys.hmacShaKeyFor(bytes);
        this.webLifetime = Duration.ofHours(webHours);
        this.mobileLifetime = Duration.ofHours(mobileHours);
    }

    public String generate(UserPrincipal principal, ClientType client, UUID sessionId) {
        Instant now = Instant.now();
        return Jwts.builder()
            .subject(principal.getUsername())
            .claim("uid", principal.getId())
            .claim("roles", principal.getRoleCodes())
            .claim(CLAIM_CLIENT, client.name())
            .claim(CLAIM_VERSION, principal.getTokenVersion())
            .claim(CLAIM_SESSION, sessionId.toString())
            .issuedAt(Date.from(now))
            .expiration(Date.from(now.plus(lifetime(client))))
            .signWith(key)
            .compact();
    }

    /** Verifies signature and expiry. Throws a JwtException when the token is invalid. */
    public Claims parse(String token) {
        return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
    }

    /** The session of a token, or null when it has none or an unreadable one (issued before PB-07). */
    public static UUID sessionOf(Claims claims) {
        String value = claims.get(CLAIM_SESSION, String.class);
        try {
            return value == null ? null : UUID.fromString(value);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    public Duration lifetime(ClientType client) {
        return client == ClientType.MOBILE ? mobileLifetime : webLifetime;
    }

    public long getExpiresInSeconds(ClientType client) {
        return lifetime(client).toSeconds();
    }
}
