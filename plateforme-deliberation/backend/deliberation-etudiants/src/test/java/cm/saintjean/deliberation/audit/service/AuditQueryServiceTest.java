package cm.saintjean.deliberation.audit.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import cm.saintjean.deliberation.audit.dto.AuditEntryResponse.Change;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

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
}
