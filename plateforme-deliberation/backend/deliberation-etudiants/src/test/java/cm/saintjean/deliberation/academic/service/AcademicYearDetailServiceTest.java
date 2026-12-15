package cm.saintjean.deliberation.academic.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.dto.YearContentResponse;
import cm.saintjean.deliberation.academic.entity.AnneeAcademique;
import cm.saintjean.deliberation.academic.repository.AnneeAcademiqueRepository;
import cm.saintjean.deliberation.audit.service.AuditQueryService;
import cm.saintjean.deliberation.exception.NotFoundException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

class AcademicYearDetailServiceTest {

    private AnneeAcademiqueRepository years;
    private YearContentQuery content;
    private AuditQueryService auditLog;
    private AcademicYearDetailService service;

    @BeforeEach
    void setUp() {
        years = mock(AnneeAcademiqueRepository.class);
        content = mock(YearContentQuery.class);
        auditLog = mock(AuditQueryService.class);
        service = new AcademicYearDetailService(years, content, auditLog);
    }

    private AnneeAcademique year(long id) {
        AnneeAcademique annee = AnneeAcademique.planifier("2025-2026", LocalDate.of(2025, 10, 1), LocalDate.of(2026, 7, 31));
        ReflectionTestUtils.setField(annee, "id", id);
        ReflectionTestUtils.setField(annee.semestre(1).orElseThrow(), "id", 9L);
        ReflectionTestUtils.setField(annee.semestre(2).orElseThrow(), "id", 10L);
        when(years.findById(id)).thenReturn(Optional.of(annee));
        return annee;
    }

    @Test
    @SuppressWarnings("unchecked")
    void theHistoryCoversTheYearAndItsTwoSemesters() {
        year(5L);
        when(auditLog.history(any())).thenReturn(List.of());

        service.history(5L);

        ArgumentCaptor<Map<String, List<Long>>> objects = ArgumentCaptor.forClass(Map.class);
        verify(auditLog).history(objects.capture());
        assertEquals(List.of(5L), objects.getValue().get("AnneeAcademique"));
        assertEquals(List.of(9L, 10L), objects.getValue().get("Semestre"));
    }

    @Test
    void theContentIsCountedForThatYear() {
        year(5L);
        YearContentResponse counts = new YearContentResponse(700, 37, 712, 40223, Map.of("PREPARATION", 34L),
            41, Map.of("SJI", 520L, "SJM", 180L), Map.of(1, 160L, 2, 150L));
        when(content.contentOf(5L)).thenReturn(counts);

        assertEquals(counts, service.content(5L));
    }

    @Test
    void anUnknownYearIsNotFound() {
        when(years.findById(99L)).thenReturn(Optional.empty());

        assertThrows(NotFoundException.class, () -> service.content(99L));
        assertThrows(NotFoundException.class, () -> service.history(99L));
        verify(content, never()).contentOf(any());
    }
}
