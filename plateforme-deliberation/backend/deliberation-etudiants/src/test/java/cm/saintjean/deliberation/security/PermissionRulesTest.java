package cm.saintjean.deliberation.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Guards the rules of PB-02 for every future change: an operation without a permission, a misspelled permission
 * or a role name written in the code makes this test fail.
 */
class PermissionRulesTest {

    private static final String ROOT = "cm.saintjean.deliberation";

    /** The only operations without a permission: signing in and out, and what everyone does on their own account. */
    private static final Set<String> OWN_ACCOUNT = Set.of(
        "AuthController.login", "AuthController.requestPasswordReset", "AuthController.confirmPasswordReset",
        "AuthController.logout", "AuthController.session",
        "ProfileController.me", "ProfileController.updateMe", "ProfileController.changePassword",
        "ProfileController.dashboard", "ProfileController.schools");

    private static final Pattern RULE = Pattern.compile("@access\\.can\\('\\w+'(, '\\w+')*\\)");
    private static final Pattern NAME = Pattern.compile("'(\\w+)'");
    private static final Pattern ROLE_IN_TEXT =
        Pattern.compile("\"[^\"\\n]*\\b(ADMIN|GESTIONNAIRE|JURY|PRESIDENT|AUDITEUR)\\b[^\"\\n]*\"");
    private static final Pattern OTHER_CHECK = Pattern.compile("hasRole|hasAnyRole|hasAuthority|hasAnyAuthority|\"ROLE_");

    /** Creates the demo accounts of the dev profile: they need the names of the default roles. */
    private static final String DEMO_ACCOUNTS = "DevDataInitializer.java";

    @Test
    void everyOperationRequiresAPermission() throws Exception {
        Set<String> open = operations().entrySet().stream()
            .filter(operation -> operation.getValue().isEmpty())
            .map(Map.Entry::getKey)
            .collect(Collectors.toCollection(TreeSet::new));
        assertEquals(new TreeSet<>(OWN_ACCOUNT), open, "operations without a permission");
    }

    @Test
    void everyRuleGoesThroughTheServiceWithExistingPermissions() throws Exception {
        Set<String> known = Arrays.stream(Permission.values()).map(Enum::name).collect(Collectors.toSet());
        Map<String, String> operations = operations();
        assertFalse(operations.isEmpty());
        operations.forEach((operation, rule) -> {
            if (rule.isEmpty()) {
                return;
            }
            assertTrue(RULE.matcher(rule).matches(), operation + " does not use @access.can(...): " + rule);
            Matcher names = NAME.matcher(rule);
            while (names.find()) {
                assertTrue(known.contains(names.group(1)), operation + " asks for an unknown permission: " + names.group(1));
            }
        });
    }

    @Test
    void noRoleNameIsWrittenInTheCode() throws IOException {
        List<String> found = new ArrayList<>();
        try (Stream<Path> files = Files.walk(Path.of("src/main/java"))) {
            for (Path file : files.filter(f -> f.toString().endsWith(".java")).toList()) {
                if (file.endsWith(DEMO_ACCOUNTS)) {
                    continue;
                }
                List<String> lines = Files.readAllLines(file);
                for (int i = 0; i < lines.size(); i++) {
                    if (ROLE_IN_TEXT.matcher(lines.get(i)).find() || OTHER_CHECK.matcher(lines.get(i)).find()) {
                        found.add(file.getFileName() + ":" + (i + 1) + " " + lines.get(i).trim());
                    }
                }
            }
        }
        assertEquals(List.of(), found, "role names or role checks in the code");
    }

    /** Every operation of the API with its rule ("" when it has none): the rule of the method, else of the class. */
    private static Map<String, String> operations() throws ClassNotFoundException {
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(RestController.class));
        Map<String, String> operations = new TreeMap<>();
        for (var candidate : scanner.findCandidateComponents(ROOT)) {
            Class<?> controller = Class.forName(candidate.getBeanClassName());
            for (Method method : controller.getDeclaredMethods()) {
                if (!AnnotatedElementUtils.hasAnnotation(method, RequestMapping.class)) {
                    continue;
                }
                PreAuthorize rule = AnnotatedElementUtils.findMergedAnnotation(method, PreAuthorize.class);
                if (rule == null) {
                    rule = AnnotatedElementUtils.findMergedAnnotation(controller, PreAuthorize.class);
                }
                String name = controller.getSimpleName() + "." + method.getName();
                while (operations.containsKey(name)) {
                    name += "'";   // two operations with the same method name are both checked
                }
                operations.put(name, rule == null ? "" : rule.value());
            }
        }
        return operations;
    }
}
