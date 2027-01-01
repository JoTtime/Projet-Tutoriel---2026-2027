package cm.saintjean.deliberation.academic.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.dto.CreateCohortRequest;
import cm.saintjean.deliberation.academic.dto.CreateCycleRequest;
import cm.saintjean.deliberation.academic.dto.CreateLevelRequest;
import cm.saintjean.deliberation.academic.dto.CreateProgrammeRequest;
import cm.saintjean.deliberation.academic.dto.UpdateCycleRequest;
import cm.saintjean.deliberation.academic.dto.UpdateLevelRequest;
import cm.saintjean.deliberation.academic.dto.UpdateProgrammeRequest;
import cm.saintjean.deliberation.academic.entity.Classe;
import cm.saintjean.deliberation.academic.entity.Cycle;
import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.academic.entity.Filiere;
import cm.saintjean.deliberation.academic.entity.Niveau;
import cm.saintjean.deliberation.academic.repository.ClasseRepository;
import cm.saintjean.deliberation.academic.repository.CycleRepository;
import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.academic.repository.FiliereRepository;
import cm.saintjean.deliberation.academic.repository.NiveauRepository;
import cm.saintjean.deliberation.academic.repository.SpecialiteRepository;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.exception.ConflictException;
import cm.saintjean.deliberation.exception.NotFoundException;
import cm.saintjean.deliberation.identity.service.AdminScope;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;

/** Multi-tenant academic structure CRUD (PB-11 slice). */
class AcademicStructureServiceTest {

    private EcoleRepository schools;
    private CycleRepository cycles;
    private FiliereRepository programmes;
    private SpecialiteRepository specialisations;
    private NiveauRepository levels;
    private ClasseRepository cohorts;
    private AdminScope scope;
    private AuditService audit;
    private JdbcTemplate jdbc;
    private AcademicStructureService service;

    private Ecole sji;
    private Ecole sjm;
    private Cycle ingCycle;
    private Filiere glProgramme;
    private Niveau level1;
    private Classe ing1Cohort;

    @BeforeEach
    void setUp() {
        schools = mock(EcoleRepository.class);
        cycles = mock(CycleRepository.class);
        programmes = mock(FiliereRepository.class);
        specialisations = mock(SpecialiteRepository.class);
        levels = mock(NiveauRepository.class);
        cohorts = mock(ClasseRepository.class);
        scope = mock(AdminScope.class);
        audit = mock(AuditService.class);
        jdbc = mock(JdbcTemplate.class);
        service = new AcademicStructureService(schools, cycles, programmes, specialisations, levels, cohorts,
            scope, audit, jdbc);

        sji = mock(Ecole.class);
        when(sji.getId()).thenReturn(1L);
        when(sji.getCode()).thenReturn("SJI");
        when(sji.getLibelle()).thenReturn("Saint Jean Ingénieur");
        when(sji.isActif()).thenReturn(true);

        sjm = mock(Ecole.class);
        when(sjm.getId()).thenReturn(2L);
        when(sjm.getCode()).thenReturn("SJM");
        when(sjm.isActif()).thenReturn(true);

        ingCycle = mock(Cycle.class);
        when(ingCycle.getId()).thenReturn(10L);
        when(ingCycle.getCode()).thenReturn("INGENIEUR");
        when(ingCycle.getLibelle()).thenReturn("Engineering");
        when(ingCycle.getEcole()).thenReturn(sji);

        glProgramme = new Filiere(sji, "Software Engineering");
        ReflectionTestUtils.setField(glProgramme, "id", 20L);

        level1 = new Niveau(sji, (short) 1, "Level 1");
        ReflectionTestUtils.setField(level1, "id", 40L);

        ing1Cohort = new Classe("ING1-SE", ingCycle, glProgramme, null, (short) 1);
        ReflectionTestUtils.setField(ing1Cohort, "id", 30L);

        when(schools.findById(1L)).thenReturn(Optional.of(sji));
        when(schools.findById(2L)).thenReturn(Optional.of(sjm));
        when(cycles.findById(10L)).thenReturn(Optional.of(ingCycle));
        when(programmes.findById(20L)).thenReturn(Optional.of(glProgramme));
        when(levels.findById(40L)).thenReturn(Optional.of(level1));
        when(levels.existsByEcoleIdAndNumero(1L, (short) 1)).thenReturn(true);
        when(levels.existsByEcoleIdAndNumero(1L, (short) 2)).thenReturn(true);
        when(cohorts.findById(30L)).thenReturn(Optional.of(ing1Cohort));
        when(scope.contains(sji)).thenReturn(true);
        when(scope.contains(sjm)).thenReturn(false);
        when(scope.schoolIds()).thenReturn(Set.of(1L));
        when(scope.schools()).thenReturn(Set.of(sji));
        when(jdbc.queryForObject(anyString(), eq(Long.class), any())).thenReturn(0L);
    }

    @Test
    void filtersStructureToRequestedAffiliatedSchoolOnly() {
        when(scope.schools()).thenReturn(Set.of(sji, sjm));
        when(cycles.findBySchoolIds(Set.of(1L))).thenReturn(List.of(ingCycle));
        when(programmes.findBySchoolIds(Set.of(1L))).thenReturn(List.of(glProgramme));
        when(specialisations.findBySchoolIds(Set.of(1L))).thenReturn(List.of());
        when(levels.findBySchoolIds(Set.of(1L))).thenReturn(List.of(level1));
        when(cohorts.findBySchoolIds(Set.of(1L))).thenReturn(List.of(ing1Cohort));

        var result = service.getStructure("SJI");

        assertEquals(1, result.schools().size());
        assertEquals("SJI", result.schools().get(0).code());
        assertEquals(1, result.cohorts().size());
    }

    @Test
    void refusesStructureForUnaffiliatedSchool() {
        assertThrows(NotFoundException.class, () -> service.getStructure("SJM"));
    }

    @Test
    void createsUpdatesAndDeletesProgrammeWithAudit() {
        when(programmes.save(any(Filiere.class))).thenAnswer(call -> {
            Filiere f = call.getArgument(0);
            if (f.getId() == null) {
                ReflectionTestUtils.setField(f, "id", 21L);
            }
            return f;
        });

        var created = service.createProgramme(new CreateProgrammeRequest(1L, "Data Science"));
        assertEquals("Data Science", created.libelle());
        verify(audit).logInSchool(eq(1L), eq("Filiere"), eq(21L), eq("CREATE"), isNull(), any(), isNull());

        var updated = service.updateProgramme(20L, new UpdateProgrammeRequest("Computer Science"));
        assertEquals("Computer Science", updated.libelle());
        verify(audit).logInSchool(eq(1L), eq("Filiere"), eq(20L), eq("UPDATE"), any(), any(), isNull());

        service.deleteProgramme(20L);
        verify(programmes).delete(glProgramme);
        verify(audit).logInSchool(eq(1L), eq("Filiere"), eq(20L), eq("DELETE"), any(), isNull(), isNull());
    }

    @Test
    void refusesDeletingProgrammeStillUsedByCohorts() {
        when(jdbc.queryForObject(eq("SELECT count(*) FROM classe WHERE filiere_id = ?"), eq(Long.class), eq(20L)))
            .thenReturn(2L);

        assertThrows(ConflictException.class, () -> service.deleteProgramme(20L));
        verify(programmes, never()).delete(any());
    }

    @Test
    void createsUpdatesAndDeletesCohortWithAudit() {
        when(cohorts.save(any(Classe.class))).thenAnswer(call -> {
            Classe c = call.getArgument(0);
            if (c.getId() == null) {
                ReflectionTestUtils.setField(c, "id", 31L);
            }
            return c;
        });

        var created = service.createCohort(new CreateCohortRequest("ING2-SE", 10L, 20L, null, 2));
        assertEquals("ING2-SE", created.libelle());
        verify(audit).logInSchool(eq(1L), eq("Classe"), eq(31L), eq("CREATE"), isNull(), any(), isNull());

        var updated = service.updateCohort(30L, new CreateCohortRequest("ING1-CS", 10L, 20L, null, 1));
        assertEquals("ING1-CS", updated.libelle());
        verify(audit).logInSchool(eq(1L), eq("Classe"), eq(30L), eq("UPDATE"), any(), any(), isNull());

        service.deleteCohort(30L);
        verify(cohorts).delete(ing1Cohort);
        verify(audit).logInSchool(eq(1L), eq("Classe"), eq(30L), eq("DELETE"), any(), isNull(), isNull());
    }

    @Test
    void refusesDeletingCohortWithDeliberations() {
        when(jdbc.queryForObject(eq("SELECT count(*) FROM deliberation WHERE classe_id = ?"), eq(Long.class), eq(30L)))
            .thenReturn(1L);

        assertThrows(ConflictException.class, () -> service.deleteCohort(30L));
        verify(cohorts, never()).delete(any());
    }

    @Test
    void refusesCohortMixingCycleAndProgrammeFromDifferentSchools() {
        when(scope.contains(sjm)).thenReturn(true);
        Filiere sjmProg = new Filiere(sjm, "Finance");
        ReflectionTestUtils.setField(sjmProg, "id", 99L);
        when(programmes.findById(99L)).thenReturn(Optional.of(sjmProg));

        assertThrows(BusinessException.class,
            () -> service.createCohort(new CreateCohortRequest("MIX-1", 10L, 99L, null, 1)));
    }

    @Test
    void createsUpdatesAndDeletesLevelWithAudit() {
        when(levels.save(any(Niveau.class))).thenAnswer(call -> {
            Niveau n = call.getArgument(0);
            if (n.getId() == null) {
                ReflectionTestUtils.setField(n, "id", 41L);
            }
            return n;
        });

        var created = service.createLevel(new CreateLevelRequest(1L, 6, "Level 6"));
        assertEquals(6, created.numero());
        verify(audit).logInSchool(eq(1L), eq("Niveau"), eq(41L), eq("CREATE"), isNull(), any(), isNull());

        var updated = service.updateLevel(40L, new UpdateLevelRequest(1, "Year 1"));
        assertEquals("Year 1", updated.libelle());
        verify(audit).logInSchool(eq(1L), eq("Niveau"), eq(40L), eq("UPDATE"), any(), any(), isNull());

        service.deleteLevel(40L);
        verify(levels).delete(level1);
        verify(audit).logInSchool(eq(1L), eq("Niveau"), eq(40L), eq("DELETE"), any(), isNull(), isNull());
    }

    @Test
    void refusesDeletingLevelUsedByCohorts() {
        when(jdbc.queryForObject(
            eq("SELECT count(*) FROM classe c JOIN cycle cy ON cy.id = c.cycle_id "
                + "WHERE cy.ecole_id = ? AND c.niveau = ?"),
            eq(Long.class), eq(1L), eq(1))).thenReturn(2L);

        assertThrows(ConflictException.class, () -> service.deleteLevel(40L));
        verify(levels, never()).delete(any());
    }

    @Test
    void refusesCreatingProgrammeLevelOrCohortInDeactivatedSchool() {
        when(sji.isActif()).thenReturn(false);

        assertThrows(BusinessException.class, () -> service.createCycle(new CreateCycleRequest(1L, "Doctorat")));
        assertThrows(BusinessException.class, () -> service.createProgramme(new CreateProgrammeRequest(1L, "New Prog")));
        assertThrows(BusinessException.class, () -> service.createLevel(new CreateLevelRequest(1L, 6, "Level 6")));
        assertThrows(BusinessException.class, () -> service.createCohort(
            new CreateCohortRequest("ING2-SE", 10L, 20L, null, 1)));
    }

    @Test
    void createsRenamesAndDeletesCycleWithGeneratedCodeAndAudit() {
        when(cycles.save(any(Cycle.class))).thenAnswer(call -> {
            Cycle c = call.getArgument(0);
            if (c.getId() == null) {
                ReflectionTestUtils.setField(c, "id", 15L);
            }
            return c;
        });
        when(cycles.existsByEcoleIdAndCodeIgnoreCase(1L, "CYCLE_PREPARATOIRE_S")).thenReturn(true);

        var created = service.createCycle(new CreateCycleRequest(1L, " Cycle Préparatoire Supérieur "));
        assertEquals("CYCLE_PREPARATOIRE_2", created.code());
        assertEquals("Cycle Préparatoire Supérieur", created.libelle());
        verify(audit).logInSchool(eq(1L), eq("Cycle"), eq(15L), eq("CREATE"), isNull(), any(), isNull());

        Cycle realCycle = new Cycle(sji, "DOCTORAT", "Doctorat");
        ReflectionTestUtils.setField(realCycle, "id", 16L);
        when(cycles.findById(16L)).thenReturn(Optional.of(realCycle));

        var renamed = service.updateCycle(16L, new UpdateCycleRequest("Doctorat en Sciences"));
        assertEquals("DOCTORAT", renamed.code());
        assertEquals("Doctorat en Sciences", renamed.libelle());
        verify(audit).logInSchool(eq(1L), eq("Cycle"), eq(16L), eq("UPDATE"), any(), any(), isNull());

        service.deleteCycle(16L);
        verify(cycles).delete(realCycle);
        verify(audit).logInSchool(eq(1L), eq("Cycle"), eq(16L), eq("DELETE"), any(), isNull(), isNull());
    }

    @Test
    void refusesDeletingCycleUsedByCohortDeliberationOrPassingRule() {
        when(jdbc.queryForObject(eq("SELECT count(*) FROM regle_passage WHERE cycle_id = ?"), eq(Long.class), eq(10L)))
            .thenReturn(1L);

        assertThrows(ConflictException.class, () -> service.deleteCycle(10L));
        verify(cycles, never()).delete(any());
    }
}
