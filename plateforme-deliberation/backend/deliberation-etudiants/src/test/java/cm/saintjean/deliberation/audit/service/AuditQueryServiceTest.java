package cm.saintjean.deliberation.audit.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.audit.controller.AuditController;
import cm.saintjean.deliberation.audit.dto.AuditEntryResponse.Change;
import cm.saintjean.deliberation.audit.dto.AuditSummaryResponse;
import cm.saintjean.deliberation.exception.NotFoundException;
import cm.saintjean.deliberation.identity.dto.PageResponse;
import cm.saintjean.deliberation.identity.service.AdminScope;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.lang.reflect.Method;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;

class AuditQueryServiceTest {

    private static Map<String, Object> year(String statut, String fin) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("libelle", "2025-2026");
        values.put("dateFin", fin);
        values.put("statut", statut);
        values.put("semestres", List.of(Map.of("rang", 1)));
        return values;
    }

    @Test
    void onlyTheValuesThatChangedAreListed() {
        List<Change> changes = AuditQueryService.changes(year("OUVERTE", "2026-07-31"), year("CLOTUREE", "2026-07-31"));

        assertEquals(List.of(new Change("statut", "OUVERTE", "CLOTUREE")), changes);
    }

    @Test
    void aValueSetForTheFirstTimeIsAChange() {
        Map<String, Object> before = new LinkedHashMap<>();
        before.put("dateDebut", null);
        Map<String, Object> after = Map.of("dateDebut", "2025-10-01");

        assertEquals(List.of(new Change("dateDebut", null, "2025-10-01")), AuditQueryService.changes(before, after));
    }

    @Test
    void aCreationHasNoChangeToCompare() {
        assertTrue(AuditQueryService.changes(null, year("PLANIFIEE", "2026-07-31")).isEmpty());
    }

    @Test
    void sensitiveActionsAreFlaggedClearly() {
        assertTrue(AuditQueryService.isSensitive("SECURITY_VIOLATION"));
        assertTrue(AuditQueryService.isSensitive("ACCOUNT_LOCKED"));
        assertTrue(AuditQueryService.isSensitive("DELETE"));
        assertTrue(AuditQueryService.isSensitive("DEACTIVATE"));
        assertTrue(AuditQueryService.isSensitive("PASSWORD_RESET"));
        assertTrue(AuditQueryService.isSensitive("UPDATE_JURY"));
        assertFalse(AuditQueryService.isSensitive("CREATE"));
        assertFalse(AuditQueryService.isSensitive("LOGIN"));
        assertFalse(AuditQueryService.isSensitive(null));
    }

    @Test
    void csvCellEscapesDelimitersQuotesNewlinesAndSpreadsheetFormulas() {
        assertEquals("", AuditQueryService.csvCell(null));
        assertEquals("plain", AuditQueryService.csvCell("plain"));
        assertEquals("\"a;b\"", AuditQueryService.csvCell("a;b"));
        assertEquals("\"say \"\"hi\"\"\"", AuditQueryService.csvCell("say \"hi\""));
        assertEquals("line1 line2", AuditQueryService.csvCell("line1\nline2"));
        assertEquals("'=CMD()", AuditQueryService.csvCell("=CMD()"));
        assertEquals("'+1+2", AuditQueryService.csvCell("+1+2"));
        assertEquals("'-1", AuditQueryService.csvCell("-1"));
        assertEquals("'@SUM(A1)", AuditQueryService.csvCell("@SUM(A1)"));
    }

    @Test
    void requestingASchoolOutsideAffiliationsReturnsEmptyWithoutQuerying() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AdminScope scope = mock(AdminScope.class);
        Ecole alpha = mock(Ecole.class);
        when(alpha.getId()).thenReturn(1L);
        when(alpha.getCode()).thenReturn("ALPHA");
        when(scope.schools()).thenReturn(Set.of(alpha));
        when(scope.managesEverySchool()).thenReturn(false);

        AuditQueryService service = new AuditQueryService(jdbc, new ObjectMapper(), scope);

        PageResponse<?> page = service.search(null, null, null, "BETA", null, null, null, 0, 25);
        assertTrue(page.content().isEmpty());
        assertEquals(0L, page.totalElements());

        AuditSummaryResponse summary = service.summary("BETA");
        assertEquals(0L, summary.total());
        assertEquals(30, summary.perDay().size());

        String csv = service.exportCsv(null, null, null, "BETA", null, null, null);
        assertTrue(csv.startsWith("ID;Date (UTC);"));
        assertEquals(1, csv.lines().count());

        verifyNoInteractions(jdbc);
    }

    @Test
    void accountWithNoSchoolsCannotReadAnyEntry() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AdminScope scope = mock(AdminScope.class);
        when(scope.schools()).thenReturn(Set.of());
        when(scope.managesEverySchool()).thenReturn(false);

        AuditQueryService service = new AuditQueryService(jdbc, new ObjectMapper(), scope);
        assertThrows(NotFoundException.class, () -> service.get(1L));
        verifyNoInteractions(jdbc);
    }

    @Test
    void auditControllerExposesOnlyReadOnlyGetEndpoints() {
        for (Method method : AuditController.class.getDeclaredMethods()) {
            RequestMapping mapping = AnnotatedElementUtils.findMergedAnnotation(method, RequestMapping.class);
            if (mapping == null) {
                continue;
            }
            assertEquals(1, mapping.method().length, method.getName() + " must declare exactly one HTTP method");
            assertEquals(RequestMethod.GET, mapping.method()[0],
                method.getName() + " must be read-only GET (audit_log is append-only)");
        }
    }
}
