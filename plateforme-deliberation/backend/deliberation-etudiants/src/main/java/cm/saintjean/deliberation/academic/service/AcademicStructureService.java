package cm.saintjean.deliberation.academic.service;

import cm.saintjean.deliberation.academic.dto.AcademicStructureResponse;
import cm.saintjean.deliberation.academic.dto.AcademicStructureResponse.CohortResponse;
import cm.saintjean.deliberation.academic.dto.AcademicStructureResponse.CurriculumSemesterOption;
import cm.saintjean.deliberation.academic.dto.AcademicStructureResponse.CycleOption;
import cm.saintjean.deliberation.academic.dto.AcademicStructureResponse.LevelOption;
import cm.saintjean.deliberation.academic.dto.AcademicStructureResponse.ProgrammeOption;
import cm.saintjean.deliberation.academic.dto.AcademicStructureResponse.SchoolOption;
import cm.saintjean.deliberation.academic.dto.AcademicStructureResponse.SpecialisationOption;
import cm.saintjean.deliberation.academic.dto.CreateCohortRequest;
import cm.saintjean.deliberation.academic.dto.CreateCycleRequest;
import cm.saintjean.deliberation.academic.dto.CreateLevelRequest;
import cm.saintjean.deliberation.academic.dto.CreateProgrammeRequest;
import cm.saintjean.deliberation.academic.dto.CreateSpecialisationRequest;
import cm.saintjean.deliberation.academic.dto.UpdateCurriculumSemesterRequest;
import cm.saintjean.deliberation.academic.dto.UpdateCycleRequest;
import cm.saintjean.deliberation.academic.dto.UpdateLevelRequest;
import cm.saintjean.deliberation.academic.dto.UpdateProgrammeRequest;
import cm.saintjean.deliberation.academic.entity.Classe;
import cm.saintjean.deliberation.academic.entity.Cycle;
import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.academic.entity.Filiere;
import cm.saintjean.deliberation.academic.entity.Niveau;
import cm.saintjean.deliberation.academic.entity.SemestreCursus;
import cm.saintjean.deliberation.academic.entity.Specialite;
import cm.saintjean.deliberation.academic.repository.ClasseRepository;
import cm.saintjean.deliberation.academic.repository.CycleRepository;
import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.academic.repository.FiliereRepository;
import cm.saintjean.deliberation.academic.repository.NiveauRepository;
import cm.saintjean.deliberation.academic.repository.SemestreCursusRepository;
import cm.saintjean.deliberation.academic.repository.SpecialiteRepository;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.exception.ConflictException;
import cm.saintjean.deliberation.exception.NotFoundException;
import cm.saintjean.deliberation.identity.service.AdminScope;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * School-scoped CRUD for cycles, programmes (filières), specialisations, levels, their curriculum semesters
 * (S1 to S10) and cohorts (classes) (PB-11 slice).
 * Every read and write is restricted to the authenticated user's affiliated schools (multi-tenant isolation),
 * and every mutation is recorded in the append-only audit log with {@code ecole_id}.
 */
@Service
public class AcademicStructureService {

    static final String ENTITY_CYCLE = "Cycle";
    static final String ENTITY_CURRICULUM_SEMESTER = "SemestreCursus";
    static final String ENTITY_PROGRAMME = "Filiere";
    static final String ENTITY_SPECIALISATION = "Specialite";
    static final String ENTITY_LEVEL = "Niveau";
    static final String ENTITY_COHORT = "Classe";

    private final EcoleRepository schools;
    private final CycleRepository cycles;
    private final FiliereRepository programmes;
    private final SpecialiteRepository specialisations;
    private final NiveauRepository levels;
    private final ClasseRepository cohorts;
    private final SemestreCursusRepository semesters;
    private final AdminScope scope;
    private final AuditService audit;
    private final JdbcTemplate jdbc;

    public AcademicStructureService(EcoleRepository schools,
                                    CycleRepository cycles,
                                    FiliereRepository programmes,
                                    SpecialiteRepository specialisations,
                                    NiveauRepository levels,
                                    ClasseRepository cohorts,
                                    AdminScope scope,
                                    AuditService audit,
                                    JdbcTemplate jdbc,
                                    SemestreCursusRepository semesters) {
        this.schools = schools;
        this.cycles = cycles;
        this.programmes = programmes;
        this.specialisations = specialisations;
        this.levels = levels;
        this.cohorts = cohorts;
        this.scope = scope;
        this.audit = audit;
        this.jdbc = jdbc;
        this.semesters = semesters;
    }

    /**
     * Lists the academic structure scoped to the caller's schools. When {@code ecoleCode} is supplied,
     * only that school's data is returned (404 if the caller is not affiliated with it).
     */
    @Transactional(readOnly = true)
    public AcademicStructureResponse getStructure(String ecoleCode) {
        Set<Ecole> ownSchools = scope.schools();
        Set<Ecole> targetSchools;
        if (ecoleCode != null && !ecoleCode.isBlank()) {
            String normalized = ecoleCode.trim();
            targetSchools = ownSchools.stream()
                .filter(e -> e.getCode().equalsIgnoreCase(normalized))
                .collect(Collectors.toSet());
            if (targetSchools.isEmpty()) {
                throw new NotFoundException("School '" + normalized + "' not found");
            }
        } else {
            targetSchools = ownSchools;
        }
        Set<Long> schoolIds = targetSchools.stream().map(Ecole::getId).collect(Collectors.toSet());
        if (schoolIds.isEmpty()) {
            return new AcademicStructureResponse(List.of(), List.of(), List.of(), List.of(), List.of(), List.of(),
                List.of());
        }
        List<SchoolOption> schoolOptions = targetSchools.stream()
            .sorted(Comparator.comparing(Ecole::getCode))
            .map(e -> new SchoolOption(e.getId(), e.getCode(), e.getLibelle()))
            .toList();
        List<CycleOption> cycleOptions = cycles.findBySchoolIds(schoolIds).stream()
            .map(c -> new CycleOption(c.getId(), c.getEcole().getId(), c.getEcole().getCode(),
                c.getCode(), c.getLibelle()))
            .toList();
        List<ProgrammeOption> programmeOptions = programmes.findBySchoolIds(schoolIds).stream()
            .map(AcademicStructureService::toProgramme)
            .toList();
        List<SpecialisationOption> specialisationOptions = specialisations.findBySchoolIds(schoolIds).stream()
            .map(AcademicStructureService::toSpecialisation)
            .toList();
        List<LevelOption> levelOptions = levels.findBySchoolIds(schoolIds).stream()
            .map(AcademicStructureService::toLevel)
            .toList();
        List<CohortResponse> cohortResponses = cohorts.findBySchoolIds(schoolIds).stream()
            .map(AcademicStructureService::toCohort)
            .toList();
        List<CurriculumSemesterOption> semesterOptions = semesters.findBySchoolIds(schoolIds).stream()
            .map(AcademicStructureService::toSemester)
            .toList();
        return new AcademicStructureResponse(schoolOptions, cycleOptions, programmeOptions,
            specialisationOptions, levelOptions, cohortResponses, semesterOptions);
    }

    // ------------------------------------------------------------------ Cycles

    @Transactional
    public CycleOption createCycle(CreateCycleRequest request) {
        Ecole school = schools.findById(request.ecoleId())
            .orElseThrow(() -> new NotFoundException("School " + request.ecoleId() + " not found"));
        assertSchoolAccess(school, "School", request.ecoleId());
        String code = normalizeCycleCode(request.code());
        String label = request.libelle().trim();
        if (cycles.existsByEcoleIdAndCodeIgnoreCase(school.getId(), code)) {
            throw new ConflictException("Cycle code '" + code + "' already exists in " + school.getCode());
        }
        if (cycles.existsByEcoleIdAndLibelleIgnoreCase(school.getId(), label)) {
            throw new ConflictException("Cycle '" + label + "' already exists in " + school.getCode());
        }
        Cycle saved = cycles.save(new Cycle(school, code, label));
        audit.logInSchool(school.getId(), ENTITY_CYCLE, saved.getId(), "CREATE", null, cycleSnapshot(saved), null);
        return toCycle(saved);
    }

    @Transactional
    public CycleOption updateCycle(Long id, UpdateCycleRequest request) {
        Cycle cycle = findAccessibleCycle(id);
        Ecole school = cycle.getEcole();
        String code = normalizeCycleCode(request.code());
        String label = request.libelle().trim();
        if (!code.equalsIgnoreCase(cycle.getCode()) && hasCycleReferences(id)) {
            throw new ConflictException("Cycle '" + cycle.getLibelle()
                + "' is used by cohorts, deliberations or progression rules; its code cannot be changed");
        }
        if (cycles.existsByEcoleIdAndCodeIgnoreCaseAndIdNot(school.getId(), code, id)) {
            throw new ConflictException("Cycle code '" + code + "' already exists in " + school.getCode());
        }
        if (cycles.existsByEcoleIdAndLibelleIgnoreCaseAndIdNot(school.getId(), label, id)) {
            throw new ConflictException("Cycle '" + label + "' already exists in " + school.getCode());
        }
        Map<String, Object> before = cycleSnapshot(cycle);
        cycle.update(code, label);
        Cycle saved = cycles.save(cycle);
        audit.logInSchool(school.getId(), ENTITY_CYCLE, saved.getId(), "UPDATE", before, cycleSnapshot(saved), null);
        return toCycle(saved);
    }

    @Transactional
    public void deleteCycle(Long id) {
        Cycle cycle = findAccessibleCycle(id);
        Ecole school = cycle.getEcole();
        if (hasCycleReferences(id)) {
            throw new ConflictException("Cycle '" + cycle.getLibelle()
                + "' is used by cohorts, deliberations or progression rules and cannot be deleted");
        }
        Map<String, Object> before = cycleSnapshot(cycle);
        cycles.delete(cycle);
        audit.logInSchool(school.getId(), ENTITY_CYCLE, id, "DELETE", before, null, null);
    }

    // ------------------------------------------------------------------ Programmes

    @Transactional
    public ProgrammeOption createProgramme(CreateProgrammeRequest request) {
        Ecole school = schools.findById(request.ecoleId())
            .orElseThrow(() -> new NotFoundException("School " + request.ecoleId() + " not found"));
        assertSchoolAccess(school, "School", request.ecoleId());
        String label = request.libelle().trim();
        if (programmes.existsByEcoleIdAndLibelleIgnoreCase(school.getId(), label)) {
            throw new ConflictException("Programme '" + label + "' already exists in " + school.getCode());
        }
        Filiere saved = programmes.save(new Filiere(school, label));
        audit.logInSchool(school.getId(), ENTITY_PROGRAMME, saved.getId(), "CREATE", null,
            Map.of("ecole", school.getCode(), "libelle", saved.getLibelle()), null);
        return toProgramme(saved);
    }

    @Transactional
    public ProgrammeOption updateProgramme(Long id, UpdateProgrammeRequest request) {
        Filiere programme = findAccessibleProgramme(id);
        Ecole school = programme.getEcole();
        String label = request.libelle().trim();
        if (programmes.existsByEcoleIdAndLibelleIgnoreCaseAndIdNot(school.getId(), label, id)) {
            throw new ConflictException("Programme '" + label + "' already exists in " + school.getCode());
        }
        Map<String, Object> before = Map.of("ecole", school.getCode(), "libelle", programme.getLibelle());
        programme.rename(label);
        Filiere saved = programmes.save(programme);
        audit.logInSchool(school.getId(), ENTITY_PROGRAMME, saved.getId(), "UPDATE", before,
            Map.of("ecole", school.getCode(), "libelle", saved.getLibelle()), null);
        return toProgramme(saved);
    }

    @Transactional
    public void deleteProgramme(Long id) {
        Filiere programme = findAccessibleProgramme(id);
        Ecole school = programme.getEcole();
        if (hasReferences("SELECT count(*) FROM specialite WHERE filiere_id = ?", id)) {
            throw new ConflictException("Programme '" + programme.getLibelle()
                + "' still has specialisations; delete them first");
        }
        if (hasReferences("SELECT count(*) FROM classe WHERE filiere_id = ?", id)) {
            throw new ConflictException("Programme '" + programme.getLibelle()
                + "' is used by one or more cohorts; delete or reassign them first");
        }
        if (hasReferences("SELECT count(*) FROM deliberation WHERE filiere_id = ?", id)
            || hasReferences("SELECT count(*) FROM regle_passage WHERE filiere_id = ?", id)) {
            throw new ConflictException("Programme '" + programme.getLibelle()
                + "' is referenced by deliberations or progression rules and cannot be deleted");
        }
        Map<String, Object> before = Map.of("ecole", school.getCode(), "libelle", programme.getLibelle());
        programmes.delete(programme);
        audit.logInSchool(school.getId(), ENTITY_PROGRAMME, id, "DELETE", before, null, null);
    }

    // ------------------------------------------------------------------ Specialisations

    @Transactional
    public SpecialisationOption createSpecialisation(CreateSpecialisationRequest request) {
        Filiere programme = findAccessibleProgramme(request.filiereId());
        Ecole school = programme.getEcole();
        String label = request.libelle().trim();
        if (specialisations.existsByFiliereIdAndLibelleIgnoreCase(programme.getId(), label)) {
            throw new ConflictException("Specialisation '" + label + "' already exists in " + programme.getLibelle());
        }
        Specialite saved = specialisations.save(new Specialite(programme, label));
        audit.logInSchool(school.getId(), ENTITY_SPECIALISATION, saved.getId(), "CREATE", null,
            Map.of("ecole", school.getCode(), "filiere", programme.getLibelle(), "libelle", saved.getLibelle()), null);
        return toSpecialisation(saved);
    }

    @Transactional
    public SpecialisationOption updateSpecialisation(Long id, CreateSpecialisationRequest request) {
        Specialite specialisation = findAccessibleSpecialisation(id);
        Ecole school = specialisation.getFiliere().getEcole();
        Filiere targetProgramme = findAccessibleProgramme(request.filiereId());
        if (!targetProgramme.getEcole().getId().equals(school.getId())) {
            throw new BusinessException("Programme '" + targetProgramme.getLibelle()
                + "' does not belong to school " + school.getCode());
        }
        String label = request.libelle().trim();
        if (specialisations.existsByFiliereIdAndLibelleIgnoreCaseAndIdNot(targetProgramme.getId(), label, id)) {
            throw new ConflictException("Specialisation '" + label + "' already exists in "
                + targetProgramme.getLibelle());
        }
        Map<String, Object> before = Map.of("ecole", school.getCode(),
            "filiere", specialisation.getFiliere().getLibelle(), "libelle", specialisation.getLibelle());
        specialisation.update(targetProgramme, label);
        Specialite saved = specialisations.save(specialisation);
        audit.logInSchool(school.getId(), ENTITY_SPECIALISATION, saved.getId(), "UPDATE", before,
            Map.of("ecole", school.getCode(), "filiere", targetProgramme.getLibelle(), "libelle", saved.getLibelle()),
            null);
        return toSpecialisation(saved);
    }

    @Transactional
    public void deleteSpecialisation(Long id) {
        Specialite specialisation = findAccessibleSpecialisation(id);
        Ecole school = specialisation.getFiliere().getEcole();
        if (hasReferences("SELECT count(*) FROM classe WHERE specialite_id = ?", id)
            || hasReferences("SELECT count(*) FROM ec WHERE specialite_id = ?", id)) {
            throw new ConflictException("Specialisation '" + specialisation.getLibelle()
                + "' is used by cohorts or course units and cannot be deleted");
        }
        Map<String, Object> before = Map.of("ecole", school.getCode(),
            "filiere", specialisation.getFiliere().getLibelle(), "libelle", specialisation.getLibelle());
        specialisations.delete(specialisation);
        audit.logInSchool(school.getId(), ENTITY_SPECIALISATION, id, "DELETE", before, null, null);
    }

    // ------------------------------------------------------------------ Levels

    @Transactional
    public LevelOption createLevel(CreateLevelRequest request) {
        Ecole school = schools.findById(request.ecoleId())
            .orElseThrow(() -> new NotFoundException("School " + request.ecoleId() + " not found"));
        assertSchoolAccess(school, "School", request.ecoleId());
        short num = (short) request.numero();
        String label = request.libelle().trim();
        if (levels.existsByEcoleIdAndNumero(school.getId(), num)) {
            throw new ConflictException("Level number " + num + " already exists in " + school.getCode());
        }
        if (levels.existsByEcoleIdAndLibelleIgnoreCase(school.getId(), label)) {
            throw new ConflictException("Level '" + label + "' already exists in " + school.getCode());
        }
        Niveau saved = levels.save(new Niveau(school, num, label));
        // every level has its two curriculum semesters from the start (S1/S2 for level 1, S3/S4 for level 2...)
        semesters.saveAll(List.of(
            new SemestreCursus(saved, 1, SemestreCursus.defaultLabel(num, 1)),
            new SemestreCursus(saved, 2, SemestreCursus.defaultLabel(num, 2))));
        audit.logInSchool(school.getId(), ENTITY_LEVEL, saved.getId(), "CREATE", null,
            Map.of("ecole", school.getCode(), "numero", (int) saved.getNumero(), "libelle", saved.getLibelle()), null);
        return toLevel(saved);
    }

    @Transactional
    public LevelOption updateLevel(Long id, UpdateLevelRequest request) {
        Niveau level = findAccessibleLevel(id);
        Ecole school = level.getEcole();
        short num = (short) request.numero();
        String label = request.libelle().trim();
        if (num != level.getNumero() && hasLevelReferences(school.getId(), level.getNumero())) {
            throw new ConflictException("Level " + level.getNumero()
                + " is used by cohorts or progression rules; its number cannot be changed");
        }
        if (levels.existsByEcoleIdAndNumeroAndIdNot(school.getId(), num, id)) {
            throw new ConflictException("Level number " + num + " already exists in " + school.getCode());
        }
        if (levels.existsByEcoleIdAndLibelleIgnoreCaseAndIdNot(school.getId(), label, id)) {
            throw new ConflictException("Level '" + label + "' already exists in " + school.getCode());
        }
        Map<String, Object> before = Map.of("ecole", school.getCode(),
            "numero", (int) level.getNumero(), "libelle", level.getLibelle());
        short oldNumber = level.getNumero();
        level.update(num, label);
        Niveau saved = levels.save(level);
        if (num != oldNumber) {
            relabelDefaultSemesters(id, oldNumber, num);
        }
        audit.logInSchool(school.getId(), ENTITY_LEVEL, saved.getId(), "UPDATE", before,
            Map.of("ecole", school.getCode(), "numero", (int) saved.getNumero(), "libelle", saved.getLibelle()), null);
        return toLevel(saved);
    }

    @Transactional
    public void deleteLevel(Long id) {
        Niveau level = findAccessibleLevel(id);
        Ecole school = level.getEcole();
        if (hasLevelReferences(school.getId(), level.getNumero())) {
            throw new ConflictException("Level '" + level.getLibelle()
                + "' is used by cohorts or progression rules and cannot be deleted");
        }
        Map<String, Object> before = Map.of("ecole", school.getCode(),
            "numero", (int) level.getNumero(), "libelle", level.getLibelle());
        semesters.deleteByNiveauId(id);
        levels.delete(level);
        audit.logInSchool(school.getId(), ENTITY_LEVEL, id, "DELETE", before, null, null);
    }

    // ------------------------------------------------------------------ Curriculum semesters (S1 to S10)

    /** Renames a curriculum semester. They are created and removed together with their level. */
    @Transactional
    public CurriculumSemesterOption updateCurriculumSemester(Long id, UpdateCurriculumSemesterRequest request) {
        SemestreCursus semester = semesters.findById(id)
            .orElseThrow(() -> new NotFoundException("Semester " + id + " not found"));
        Ecole school = semester.getNiveau().getEcole();
        assertSchoolAccess(school, "Semester", id);
        String label = request.libelle().trim();
        if (semesters.existsByNiveauEcoleIdAndLibelleIgnoreCaseAndIdNot(school.getId(), label, id)) {
            throw new ConflictException("Semester '" + label + "' already exists in " + school.getCode());
        }
        Map<String, Object> before = semesterSnapshot(semester);
        semester.rename(label);
        SemestreCursus saved = semesters.save(semester);
        audit.logInSchool(school.getId(), ENTITY_CURRICULUM_SEMESTER, id, "UPDATE", before,
            semesterSnapshot(saved), null);
        return toSemester(saved);
    }

    // ------------------------------------------------------------------ Cohorts (classes)

    @Transactional
    public CohortResponse createCohort(CreateCohortRequest request) {
        Cycle cycle = findAccessibleCycle(request.cycleId());
        Ecole school = cycle.getEcole();
        Filiere programme = findAccessibleProgramme(request.filiereId());
        if (!programme.getEcole().getId().equals(school.getId())) {
            throw new BusinessException("Programme '" + programme.getLibelle()
                + "' does not belong to school " + school.getCode());
        }
        assertLevelConfigured(school, (short) request.niveau());
        Specialite specialisation = resolveSpecialisation(request.specialiteId(), programme);
        String label = request.libelle().trim();
        if (cohorts.existsByCycleEcoleIdAndLibelleIgnoreCase(school.getId(), label)) {
            throw new ConflictException("Cohort '" + label + "' already exists in " + school.getCode());
        }
        Classe saved = cohorts.save(new Classe(label, cycle, programme, specialisation, (short) request.niveau()));
        audit.logInSchool(school.getId(), ENTITY_COHORT, saved.getId(), "CREATE", null,
            cohortSnapshot(saved), null);
        return toCohort(saved);
    }

    @Transactional
    public CohortResponse updateCohort(Long id, CreateCohortRequest request) {
        Classe cohort = findAccessibleCohort(id);
        Ecole school = cohort.getCycle().getEcole();
        Cycle cycle = findAccessibleCycle(request.cycleId());
        if (!cycle.getEcole().getId().equals(school.getId())) {
            throw new BusinessException("Cycle '" + cycle.getLibelle()
                + "' does not belong to school " + school.getCode());
        }
        Filiere programme = findAccessibleProgramme(request.filiereId());
        if (!programme.getEcole().getId().equals(school.getId())) {
            throw new BusinessException("Programme '" + programme.getLibelle()
                + "' does not belong to school " + school.getCode());
        }
        assertLevelConfigured(school, (short) request.niveau());
        Specialite specialisation = resolveSpecialisation(request.specialiteId(), programme);
        String label = request.libelle().trim();
        if (cohorts.existsByCycleEcoleIdAndLibelleIgnoreCaseAndIdNot(school.getId(), label, id)) {
            throw new ConflictException("Cohort '" + label + "' already exists in " + school.getCode());
        }
        Map<String, Object> before = cohortSnapshot(cohort);
        cohort.update(label, cycle, programme, specialisation, (short) request.niveau());
        Classe saved = cohorts.save(cohort);
        audit.logInSchool(school.getId(), ENTITY_COHORT, saved.getId(), "UPDATE", before,
            cohortSnapshot(saved), null);
        return toCohort(saved);
    }

    @Transactional
    public void deleteCohort(Long id) {
        Classe cohort = findAccessibleCohort(id);
        Ecole school = cohort.getCycle().getEcole();
        if (hasReferences("SELECT count(*) FROM deliberation WHERE classe_id = ?", id)) {
            throw new ConflictException("Cohort '" + cohort.getLibelle()
                + "' already has deliberation sessions and cannot be deleted");
        }
        if (hasReferences("SELECT count(*) FROM etudiant WHERE classe_id = ?", id)
            || hasReferences("SELECT count(*) FROM inscription_annuelle WHERE classe_id = ?", id)) {
            throw new ConflictException("Cohort '" + cohort.getLibelle()
                + "' has enrolled students and cannot be deleted");
        }
        Map<String, Object> before = cohortSnapshot(cohort);
        cohorts.delete(cohort);
        audit.logInSchool(school.getId(), ENTITY_COHORT, id, "DELETE", before, null, null);
    }

    // ------------------------------------------------------------------ helpers

    private Cycle findAccessibleCycle(Long id) {
        Cycle cycle = cycles.findById(id).orElseThrow(() -> new NotFoundException("Cycle " + id + " not found"));
        assertSchoolAccess(cycle.getEcole(), "Cycle", id);
        return cycle;
    }

    private Filiere findAccessibleProgramme(Long id) {
        Filiere programme = programmes.findById(id)
            .orElseThrow(() -> new NotFoundException("Programme " + id + " not found"));
        assertSchoolAccess(programme.getEcole(), "Programme", id);
        return programme;
    }

    private Specialite findAccessibleSpecialisation(Long id) {
        Specialite spec = specialisations.findById(id)
            .orElseThrow(() -> new NotFoundException("Specialisation " + id + " not found"));
        assertSchoolAccess(spec.getFiliere().getEcole(), "Specialisation", id);
        return spec;
    }

    private Niveau findAccessibleLevel(Long id) {
        Niveau level = levels.findById(id).orElseThrow(() -> new NotFoundException("Level " + id + " not found"));
        assertSchoolAccess(level.getEcole(), "Level", id);
        return level;
    }

    private void assertLevelConfigured(Ecole school, short numero) {
        if (!levels.existsByEcoleIdAndNumero(school.getId(), numero)) {
            throw new BusinessException("Level " + numero + " is not configured for school " + school.getCode());
        }
    }

    private boolean hasLevelReferences(Long schoolId, short numero) {
        Long classeCount = jdbc.queryForObject(
            "SELECT count(*) FROM classe c JOIN cycle cy ON cy.id = c.cycle_id "
                + "WHERE cy.ecole_id = ? AND c.niveau = ?",
            Long.class, schoolId, (int) numero);
        if (classeCount != null && classeCount > 0) {
            return true;
        }
        Long ruleCount = jdbc.queryForObject(
            "SELECT count(*) FROM regle_passage r JOIN cycle cy ON cy.id = r.cycle_id "
                + "WHERE cy.ecole_id = ? AND r.niveau_depart = ?",
            Long.class, schoolId, (int) numero);
        return ruleCount != null && ruleCount > 0;
    }

    private boolean hasCycleReferences(Long cycleId) {
        return hasReferences("SELECT count(*) FROM classe WHERE cycle_id = ?", cycleId)
            || hasReferences("SELECT count(*) FROM deliberation WHERE cycle_id = ?", cycleId)
            || hasReferences("SELECT count(*) FROM regle_passage WHERE cycle_id = ?", cycleId);
    }

    private static String normalizeCycleCode(String code) {
        return code.trim().toUpperCase(Locale.ROOT);
    }

    /** After a level number change, semesters still carrying their automatic label follow the new number. */
    private void relabelDefaultSemesters(Long levelId, int oldNumber, int newNumber) {
        for (SemestreCursus semester : semesters.findByNiveauIdOrderByRang(levelId)) {
            if (semester.getLibelle().equals(SemestreCursus.defaultLabel(oldNumber, semester.getRang()))) {
                semester.rename(SemestreCursus.defaultLabel(newNumber, semester.getRang()));
                semesters.save(semester);
            }
        }
    }

    private static CycleOption toCycle(Cycle c) {
        return new CycleOption(c.getId(), c.getEcole().getId(), c.getEcole().getCode(), c.getCode(), c.getLibelle());
    }

    private static Map<String, Object> cycleSnapshot(Cycle c) {
        return Map.of("ecole", c.getEcole().getCode(), "code", c.getCode(), "libelle", c.getLibelle());
    }

    private static CurriculumSemesterOption toSemester(SemestreCursus s) {
        Niveau level = s.getNiveau();
        return new CurriculumSemesterOption(s.getId(), level.getId(), level.getEcole().getId(),
            level.getEcole().getCode(), level.getNumero(), level.getLibelle(), s.getRang(),
            s.curriculumNumber(), s.getLibelle());
    }

    private static Map<String, Object> semesterSnapshot(SemestreCursus s) {
        return Map.of("ecole", s.getNiveau().getEcole().getCode(), "niveau", (int) s.getNiveau().getNumero(),
            "numero", s.curriculumNumber(), "libelle", s.getLibelle());
    }

    private static LevelOption toLevel(Niveau n) {
        return new LevelOption(n.getId(), n.getEcole().getId(), n.getEcole().getCode(), n.getNumero(), n.getLibelle());
    }

    private Classe findAccessibleCohort(Long id) {
        Classe cohort = cohorts.findById(id)
            .orElseThrow(() -> new NotFoundException("Cohort " + id + " not found"));
        assertSchoolAccess(cohort.getCycle().getEcole(), "Cohort", id);
        return cohort;
    }

    private Specialite resolveSpecialisation(Long specialiteId, Filiere programme) {
        if (specialiteId == null) {
            return null;
        }
        Specialite specialisation = findAccessibleSpecialisation(specialiteId);
        if (!specialisation.getFiliere().getId().equals(programme.getId())) {
            throw new BusinessException("Specialisation '" + specialisation.getLibelle()
                + "' does not belong to programme '" + programme.getLibelle() + "'");
        }
        return specialisation;
    }

    private void assertSchoolAccess(Ecole school, String entity, Long id) {
        if (!scope.contains(school)) {
            throw new NotFoundException(entity + " " + id + " not found");
        }
    }

    private boolean hasReferences(String sql, Long id) {
        Long count = jdbc.queryForObject(sql, Long.class, id);
        return count != null && count > 0;
    }

    private static Map<String, Object> cohortSnapshot(Classe c) {
        Filiere filiere = c.resolvedFiliere();
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("ecole", c.getCycle().getEcole().getCode());
        map.put("cycle", c.getCycle().getCode());
        map.put("filiere", filiere != null ? filiere.getLibelle() : null);
        map.put("specialite", c.getSpecialite() != null ? c.getSpecialite().getLibelle() : null);
        map.put("niveau", (int) c.getNiveau());
        map.put("libelle", c.getLibelle());
        return map;
    }

    private static ProgrammeOption toProgramme(Filiere f) {
        return new ProgrammeOption(f.getId(), f.getEcole().getId(), f.getEcole().getCode(), f.getLibelle());
    }

    private static SpecialisationOption toSpecialisation(Specialite s) {
        return new SpecialisationOption(s.getId(), s.getFiliere().getId(), s.getFiliere().getLibelle(),
            s.getFiliere().getEcole().getCode(), s.getLibelle());
    }

    private static CohortResponse toCohort(Classe c) {
        Filiere filiere = c.resolvedFiliere();
        return new CohortResponse(
            c.getId(),
            c.getLibelle(),
            c.getCycle().getEcole().getCode(),
            c.getCycle().getId(),
            c.getCycle().getCode(),
            c.getCycle().getLibelle(),
            filiere != null ? filiere.getId() : null,
            filiere != null ? filiere.getLibelle() : null,
            c.getSpecialite() != null ? c.getSpecialite().getId() : null,
            c.getSpecialite() != null ? c.getSpecialite().getLibelle() : null,
            c.getNiveau());
    }
}
