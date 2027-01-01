package cm.saintjean.deliberation.academic.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.dto.AcademicYearResponse;
import cm.saintjean.deliberation.academic.dto.ChangeYearStatusRequest;
import cm.saintjean.deliberation.academic.dto.CreateAcademicYearRequest;
import cm.saintjean.deliberation.academic.dto.SemesterRequest;
import cm.saintjean.deliberation.academic.dto.UpdateAcademicYearRequest;
import cm.saintjean.deliberation.academic.dto.UpdateSemesterRequest;
import cm.saintjean.deliberation.academic.entity.AnneeAcademique;
import cm.saintjean.deliberation.academic.entity.StatutAnnee;
import cm.saintjean.deliberation.academic.repository.AnneeAcademiqueRepository;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.exception.ConflictException;
import cm.saintjean.deliberation.identity.service.AdminScope;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

/** Academic years (PB-10, UC-04): label and dates, two semesters, life cycle, one open year, audit with reason. */
class AcademicYearServiceTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 14);

    private AnneeAcademiqueRepository years;
    private AuditService audit;
    private OpenDeliberationsCheck deliberations;
    private AdminScope scope;
    private AcademicYearService service;

    @BeforeEach
    void setUp() {
        years = mock(AnneeAcademiqueRepository.class);
        audit = mock(AuditService.class);
        deliberations = mock(OpenDeliberationsCheck.class);
        Clock clock = Clock.fixed(TODAY.atStartOfDay(ZoneId.of("Africa/Douala")).toInstant(), ZoneId.of("Africa/Douala"));
        scope = mock(AdminScope.class);
        service = new AcademicYearService(years, audit, scope, List.of(deliberations), clock);
        when(years.save(any(AnneeAcademique.class))).thenAnswer(call -> call.getArgument(0));
        when(years.findFirstByStatut(StatutAnnee.OUVERTE)).thenReturn(Optional.empty());
        when(deliberations.unclosedDeliberations(anyLong())).thenReturn(List.of());
    }

    private AnneeAcademique year(long id, String libelle, LocalDate debut, LocalDate fin) {
        AnneeAcademique annee = AnneeAcademique.planifier(libelle, debut, fin);
        ReflectionTestUtils.setField(annee, "id", id);
        when(years.findById(id)).thenReturn(Optional.of(annee));
        return annee;
    }

    private AnneeAcademique year2026(long id) {
        return year(id, "2026-2027", LocalDate.of(2026, 10, 1), LocalDate.of(2027, 7, 31));
    }

    private static ChangeYearStatusRequest status(StatutAnnee statut, String motif) {
        return new ChangeYearStatusRequest(statut, motif);
    }

    // ------------------------------------------------------------------ creation

    @Test
    void aNewYearIsPlannedWithItsTwoSemesters() {
        AcademicYearResponse created = service.create(new CreateAcademicYearRequest(
            " 2026-2027 ", LocalDate.of(2026, 10, 1), LocalDate.of(2027, 7, 31), null));

        assertEquals("2026-2027", created.libelle());
        assertEquals(StatutAnnee.PLANIFIEE, created.statut());
        assertEquals(2, created.semestres().size());
        assertEquals("Semestre 1", created.semestres().get(0).libelle());
        assertEquals(LocalDate.of(2026, 10, 1), created.semestres().get(0).dateDebut());
        assertEquals(LocalDate.of(2027, 2, 28), created.semestres().get(0).dateFin());
        assertEquals("Semestre 2", created.semestres().get(1).libelle());
        assertEquals(LocalDate.of(2027, 3, 1), created.semestres().get(1).dateDebut());
        assertEquals(LocalDate.of(2027, 7, 31), created.semestres().get(1).dateFin());
        verify(audit).log(eq("AnneeAcademique"), any(), eq("CREATE"), isNull(), any(), isNull());
    }

    @Test
    void theEndOfFebruaryFollowsLeapYears() {
        AcademicYearResponse created = service.create(new CreateAcademicYearRequest(
            "2027-2028", LocalDate.of(2027, 9, 1), LocalDate.of(2028, 7, 31), "Calendar voted by the council"));

        assertEquals(LocalDate.of(2028, 2, 29), created.semestres().get(0).dateFin());
        verify(audit).log(eq("AnneeAcademique"), any(), eq("CREATE"), isNull(), any(), eq("Calendar voted by the council"));
    }

    @Test
    void semesterDatesStayEmptyWhenTheYearEndsBeforeMarch() {
        AcademicYearResponse created = service.create(new CreateAcademicYearRequest(
            "2026-2027", LocalDate.of(2026, 10, 1), LocalDate.of(2027, 2, 15), null));

        assertNull(created.semestres().get(0).dateDebut());
        assertNull(created.semestres().get(1).dateFin());
    }

    @Test
    void theLabelMustCoverTwoFollowingYears() {
        BusinessException error = assertThrows(BusinessException.class, () -> service.create(
            new CreateAcademicYearRequest("2026-2028", LocalDate.of(2026, 10, 1), LocalDate.of(2028, 7, 31), null)));
        assertTrue(error.getMessage().contains("2026-2027"));
    }

    @Test
    void theDatesMustFallInTheYearsOfTheLabel() {
        assertThrows(BusinessException.class, () -> service.create(
            new CreateAcademicYearRequest("2026-2027", LocalDate.of(2025, 10, 1), LocalDate.of(2027, 7, 31), null)));
        BusinessException error = assertThrows(BusinessException.class, () -> service.create(
            new CreateAcademicYearRequest("2026-2027", LocalDate.of(2026, 10, 1), LocalDate.of(2028, 7, 31), null)));
        assertTrue(error.getMessage().contains("2027"));
        verify(years, never()).save(any());
    }

    @Test
    void aLabelIsUsedOnce() {
        when(years.existsByLibelle("2026-2027")).thenReturn(true);

        assertThrows(ConflictException.class, () -> service.create(
            new CreateAcademicYearRequest("2026-2027", LocalDate.of(2026, 10, 1), LocalDate.of(2027, 7, 31), null)));
        verify(years, never()).save(any());
    }

    // ------------------------------------------------------------------ opening

    @Test
    void aPlannedYearOpensAndTheOpeningIsAudited() {
        year2026(1L);

        AcademicYearResponse opened = service.changeStatus(1L, status(StatutAnnee.OUVERTE, null));

        assertEquals(StatutAnnee.OUVERTE, opened.statut());
        verify(audit).log(eq("AnneeAcademique"), eq(1L), eq("OPEN"), any(), any(), isNull());
    }

    @Test
    void onlyOneYearIsOpenAtATime() {
        year2026(1L);
        AnneeAcademique open = year(2L, "2025-2026", LocalDate.of(2025, 10, 1), LocalDate.of(2026, 7, 31));
        open.ouvrir();
        when(years.findFirstByStatut(StatutAnnee.OUVERTE)).thenReturn(Optional.of(open));

        ConflictException error = assertThrows(ConflictException.class,
            () -> service.changeStatus(1L, status(StatutAnnee.OUVERTE, null)));

        assertTrue(error.getMessage().contains("2025-2026 is already open"));
        verify(years, never()).save(any());
        verify(audit, never()).log(anyString(), any(), anyString(), any(), any(), any());
    }

    // ------------------------------------------------------------------ closing

    @Test
    void closingNeedsAReason() {
        year2026(1L).ouvrir();

        assertThrows(BusinessException.class, () -> service.changeStatus(1L, status(StatutAnnee.CLOTUREE, "  ")));
    }

    @Test
    void anOpenYearClosesWithItsReasonInTheAuditLog() {
        year2026(1L).ouvrir();

        AcademicYearResponse closed = service.changeStatus(1L, status(StatutAnnee.CLOTUREE, "All deliberations closed"));

        assertEquals(StatutAnnee.CLOTUREE, closed.statut());
        ArgumentCaptor<Map<String, Object>> before = ArgumentCaptor.captor();
        ArgumentCaptor<Map<String, Object>> after = ArgumentCaptor.captor();
        verify(audit).log(eq("AnneeAcademique"), eq(1L), eq("CLOSE"), before.capture(), after.capture(),
            eq("All deliberations closed"));
        assertEquals("OUVERTE", before.getValue().get("statut"));
        assertEquals("CLOTUREE", after.getValue().get("statut"));
    }

    @Test
    void aYearWithUnclosedDeliberationsStaysOpenAndTheyAreListed() {
        AnneeAcademique annee = year2026(1L);
        annee.ouvrir();
        when(deliberations.unclosedDeliberations(1L)).thenReturn(List.of(
            "Génie Civil (GC) · INGENIEUR · level 4 · PREPARATION", "ISI · INGENIEUR · level 3 · EN_COURS"));

        BusinessException error = assertThrows(BusinessException.class,
            () -> service.changeStatus(1L, status(StatutAnnee.CLOTUREE, "End of year")));

        assertTrue(error.getMessage().startsWith("2 deliberation(s) of 2026-2027 are not closed yet"));
        assertTrue(error.getMessage().contains("ISI · INGENIEUR · level 3 · EN_COURS"));
        assertEquals(StatutAnnee.OUVERTE, annee.getStatut());
        verify(audit, never()).log(anyString(), any(), anyString(), any(), any(), any());
    }

    @Test
    void aPastPlannedYearClosesDirectly() {
        year(3L, "2024-2025", LocalDate.of(2024, 10, 1), LocalDate.of(2025, 7, 31));

        AcademicYearResponse closed = service.changeStatus(3L, status(StatutAnnee.CLOTUREE, "Past year, test data"));

        assertEquals(StatutAnnee.CLOTUREE, closed.statut());
    }

    @Test
    void aPlannedYearThatIsNotOverMustBeOpenedFirst() {
        year2026(1L);

        BusinessException error = assertThrows(BusinessException.class,
            () -> service.changeStatus(1L, status(StatutAnnee.CLOTUREE, "Too early")));
        assertTrue(error.getMessage().contains("not over yet"));
    }

    // ------------------------------------------------------------------ archiving and no way back

    @Test
    void onlyAClosedYearIsArchived() {
        AnneeAcademique annee = year2026(1L);
        annee.ouvrir();
        assertThrows(BusinessException.class, () -> service.changeStatus(1L, status(StatutAnnee.ARCHIVEE, "Too early")));

        annee.cloturer(TODAY);
        AcademicYearResponse archived = service.changeStatus(1L, status(StatutAnnee.ARCHIVEE, "Results archived"));

        assertEquals(StatutAnnee.ARCHIVEE, archived.statut());
        verify(audit).log(eq("AnneeAcademique"), eq(1L), eq("ARCHIVE"), any(), any(), eq("Results archived"));
    }

    @Test
    void aClosedYearIsNeverReopened() {
        AnneeAcademique annee = year2026(1L);
        annee.ouvrir();
        annee.cloturer(TODAY);
        AnneeAcademique other = year(2L, "2027-2028", LocalDate.of(2027, 10, 1), LocalDate.of(2028, 7, 31));
        other.ouvrir();
        when(years.findFirstByStatut(StatutAnnee.OUVERTE)).thenReturn(Optional.of(other));

        BusinessException error = assertThrows(BusinessException.class,
            () -> service.changeStatus(1L, status(StatutAnnee.OUVERTE, null)));
        assertTrue(error.getMessage().contains("CLOTUREE: it cannot become OUVERTE"));
        assertThrows(BusinessException.class, () -> service.changeStatus(1L, status(StatutAnnee.PLANIFIEE, null)));
        assertEquals(StatutAnnee.CLOTUREE, annee.getStatut());
    }

    // ------------------------------------------------------------------ editing

    @Test
    void aPlannedYearAndItsSemestersAreEditedAndEachChangeIsAudited() {
        year2026(1L);

        AcademicYearResponse updated = service.update(1L, new UpdateAcademicYearRequest(
            "2026-2027", LocalDate.of(2026, 9, 15), LocalDate.of(2027, 7, 31),
            List.of(new SemesterRequest(1, "Semestre 1", LocalDate.of(2026, 9, 15), LocalDate.of(2027, 2, 20)),
                new SemesterRequest(2, "Semestre 2", LocalDate.of(2027, 2, 21), LocalDate.of(2027, 7, 31))),
            null));

        assertEquals(LocalDate.of(2026, 9, 15), updated.dateDebut());
        assertEquals(LocalDate.of(2027, 2, 21), updated.semestres().get(1).dateDebut());
        verify(audit).log(eq("AnneeAcademique"), eq(1L), eq("UPDATE"), any(), any(), isNull());
        verify(audit, times(2)).log(eq("Semestre"), any(), eq("UPDATE"), any(), any(), isNull());
    }

    @Test
    void anOpenYearIsEditedOnlyWithAReasonThatGoesToTheAuditLog() {
        year2026(1L).ouvrir();
        UpdateSemesterRequest noReason = new UpdateSemesterRequest(
            "Semestre 1", LocalDate.of(2026, 10, 1), LocalDate.of(2027, 2, 14), null);
        assertThrows(BusinessException.class, () -> service.updateSemester(1L, 1, noReason));

        service.updateSemester(1L, 1, new UpdateSemesterRequest(
            "Semestre 1", LocalDate.of(2026, 10, 1), LocalDate.of(2027, 2, 14), "Exams moved by the council"));

        ArgumentCaptor<Map<String, Object>> after = ArgumentCaptor.captor();
        verify(audit).log(eq("Semestre"), any(), eq("UPDATE"), any(), after.capture(), eq("Exams moved by the council"));
        assertEquals("2027-02-14", after.getValue().get("dateFin"));
    }

    @Test
    void aClosedYearIsReadOnly() {
        AnneeAcademique annee = year2026(1L);
        annee.ouvrir();
        annee.cloturer(TODAY);

        assertThrows(BusinessException.class, () -> service.update(1L, new UpdateAcademicYearRequest(
            "2026-2027", LocalDate.of(2026, 10, 1), LocalDate.of(2027, 7, 31), null, "Correction")));
        assertThrows(BusinessException.class, () -> service.updateSemester(1L, 1, new UpdateSemesterRequest(
            "Semestre 1", null, null, "Correction")));
    }

    @Test
    void semestersMustFallInsideTheYearAndFollowEachOther() {
        year2026(1L);

        BusinessException outside = assertThrows(BusinessException.class, () -> service.updateSemester(1L, 1,
            new UpdateSemesterRequest("Semestre 1", LocalDate.of(2026, 9, 1), LocalDate.of(2027, 2, 28), null)));
        assertTrue(outside.getMessage().contains("inside the year"));

        // a refused edit is rolled back in the application; here the next case starts from a fresh year
        year2026(1L);
        BusinessException overlap = assertThrows(BusinessException.class, () -> service.updateSemester(1L, 2,
            new UpdateSemesterRequest("Semestre 2", LocalDate.of(2027, 2, 15), LocalDate.of(2027, 7, 31), null)));
        assertTrue(overlap.getMessage().contains("Semester 2 must start after semester 1 ends (2027-02-28)"));

        year2026(1L);
        assertThrows(BusinessException.class, () -> service.updateSemester(1L, 2,
            new UpdateSemesterRequest("Semestre 2", LocalDate.of(2027, 3, 1), null, null)));
    }

    @Test
    void shorteningTheYearPastItsSemestersIsRefused() {
        year2026(1L);

        assertThrows(BusinessException.class, () -> service.update(1L, new UpdateAcademicYearRequest(
            "2026-2027", LocalDate.of(2026, 10, 1), LocalDate.of(2027, 6, 30), null, null)));
    }

    @Test
    void anEditThatChangesNothingWritesNoAuditLine() {
        year2026(1L);

        service.update(1L, new UpdateAcademicYearRequest(
            "2026-2027", LocalDate.of(2026, 10, 1), LocalDate.of(2027, 7, 31), null, null));

        verify(audit, never()).log(anyString(), any(), anyString(), any(), any(), any());
    }

    /** The years are shared: someone who manages one school must not open or close them for the others. */
    @Test
    void someoneWhoManagesOneSchoolReadsTheYearsButChangesNone() {
        AnneeAcademique annee = year2026(1L);
        doThrow(new BusinessException("every school")).when(scope).assertManagesEverySchool(anyString());

        assertThrows(BusinessException.class, () -> service.create(new CreateAcademicYearRequest(
            "2027-2028", LocalDate.of(2027, 10, 1), LocalDate.of(2028, 7, 31), null)));
        assertThrows(BusinessException.class, () -> service.update(1L, new UpdateAcademicYearRequest(
            "2026-2027", LocalDate.of(2026, 10, 2), LocalDate.of(2027, 7, 31), null, null)));
        assertThrows(BusinessException.class, () -> service.updateSemester(1L, 1,
            new UpdateSemesterRequest("First semester", LocalDate.of(2026, 10, 1), LocalDate.of(2027, 2, 28), null)));
        assertThrows(BusinessException.class, () -> service.changeStatus(1L, status(StatutAnnee.OUVERTE, null)));

        assertEquals(StatutAnnee.PLANIFIEE, annee.getStatut());
        assertEquals("2026-2027", service.get(1L).libelle());
        verify(years, never()).save(any());
        verify(audit, never()).log(anyString(), any(), anyString(), any(), any(), any());
    }

    @Test
    void theCurrentYearIsTheOpenOne() {
        AnneeAcademique open = year2026(1L);
        open.ouvrir();
        when(years.findFirstByStatut(StatutAnnee.OUVERTE)).thenReturn(Optional.of(open));

        assertEquals("2026-2027", service.current().orElseThrow().libelle());
    }
}
