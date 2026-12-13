package cm.saintjean.deliberation.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.cors.CorsConfiguration;

class SecurityConfigTest {

    @Test
    void allowsPrivateLanOriginForMobileDevelopmentServer() {
        var source = new SecurityConfig().corsConfigurationSource(
            "http://localhost:4200",
            "http://10.*.*.*:8100,http://192.168.*.*:8100,http://172.16.*.*:8100");
        var request = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        CorsConfiguration configuration = source.getCorsConfiguration(request);

        assertEquals("http://192.168.1.42:8100", configuration.checkOrigin("http://192.168.1.42:8100"));
    }

    @Test
    void doesNotAllowAnUnlistedPublicOriginThroughLanPattern() {
        var source = new SecurityConfig().corsConfigurationSource(
            "http://localhost:4200",
            "http://192.168.*.*:8100");
        var request = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        CorsConfiguration configuration = source.getCorsConfiguration(request);

        assertNull(configuration.checkOrigin("http://example.com:8100"));
    }
}
