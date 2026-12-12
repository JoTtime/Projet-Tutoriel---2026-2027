package cm.saintjean.deliberation;

import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest
@ActiveProfiles("test")
@Disabled("JPA repositories now exist: this test needs a PostgreSQL database (Testcontainers). Enable it once one is configured.")
class DeliberationEtudiantsApplicationTests {

    @Test
    void contextLoads() {
    }
}
