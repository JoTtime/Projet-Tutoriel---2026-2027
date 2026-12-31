package cm.saintjean.deliberation.academic;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/** PB-64: the schools exist only as data. This test fails as soon as someone writes the name of one in the code. */
class NoSchoolNameInTheCodeTest {

    private static final Pattern SCHOOL =
        Pattern.compile("\\bSJ[IM]\\b|saint ?jean(?!\\.deliberation)|both schools|two schools", Pattern.CASE_INSENSITIVE);

    /** Creates the demo accounts and cohorts of the dev profile: they need two example schools. */
    private static final String DEMO_DATA = "DevDataInitializer.java";

    @Test
    void noSchoolIsNamedInTheCode() throws IOException {
        List<String> found = new ArrayList<>();
        try (Stream<Path> files = Files.walk(Path.of("src/main/java"))) {
            for (Path file : files.filter(f -> f.toString().endsWith(".java") && !f.endsWith(DEMO_DATA)).toList()) {
                List<String> lines = Files.readAllLines(file);
                for (int i = 0; i < lines.size(); i++) {
                    if (SCHOOL.matcher(lines.get(i)).find()) {
                        found.add(file.getFileName() + ":" + (i + 1) + " " + lines.get(i).trim());
                    }
                }
            }
        }
        assertEquals(List.of(), found, "schools named in the code");
    }
}
