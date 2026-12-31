package cm.saintjean.deliberation.academic.controller;

import cm.saintjean.deliberation.academic.dto.AcademicStructureResponse;
import cm.saintjean.deliberation.academic.dto.AcademicStructureResponse.CohortResponse;
import cm.saintjean.deliberation.academic.dto.AcademicStructureResponse.CurriculumSemesterOption;
import cm.saintjean.deliberation.academic.dto.AcademicStructureResponse.CycleOption;
import cm.saintjean.deliberation.academic.dto.AcademicStructureResponse.LevelOption;
import cm.saintjean.deliberation.academic.dto.AcademicStructureResponse.ProgrammeOption;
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
import cm.saintjean.deliberation.academic.service.AcademicStructureService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Admin CRUD for cycles, programmes, levels, curriculum semesters and cohorts (PB-11 slice, multi-tenant scoped to
 * the caller's schools).
 */
@RestController
@RequestMapping("/api/v1/academic-structure")
@Tag(name = "Academic structure")
public class AcademicStructureController {

    private static final String MANAGE = "@access.can('MANAGE_REFERENCE_DATA')";

    private final AcademicStructureService service;

    public AcademicStructureController(AcademicStructureService service) {
        this.service = service;
    }

    @Operation(summary = "List schools, cycles, programmes, specialisations and cohorts scoped to the caller")
    @GetMapping
    @PreAuthorize(MANAGE)
    public AcademicStructureResponse getStructure(@RequestParam(required = false) String ecoleCode) {
        return service.getStructure(ecoleCode);
    }

    // ---- Cycles

    @Operation(summary = "Create a cycle (for example LICENCE, MASTER, INGENIEUR) inside one of the caller's schools")
    @PostMapping("/cycles")
    @PreAuthorize(MANAGE)
    public ResponseEntity<CycleOption> createCycle(@Valid @RequestBody CreateCycleRequest request) {
        CycleOption created = service.createCycle(request);
        return ResponseEntity.created(URI.create("/api/v1/academic-structure/cycles/" + created.id())).body(created);
    }

    @Operation(summary = "Change the code and label of a cycle of the caller's school")
    @PutMapping("/cycles/{id}")
    @PreAuthorize(MANAGE)
    public CycleOption updateCycle(@PathVariable Long id, @Valid @RequestBody UpdateCycleRequest request) {
        return service.updateCycle(id, request);
    }

    @Operation(summary = "Delete an unused cycle of the caller's school")
    @DeleteMapping("/cycles/{id}")
    @PreAuthorize(MANAGE)
    public ResponseEntity<Void> deleteCycle(@PathVariable Long id) {
        service.deleteCycle(id);
        return ResponseEntity.noContent().build();
    }

    // ---- Programmes

    @Operation(summary = "Create a programme (filière) inside one of the caller's schools")
    @PostMapping("/programmes")
    @PreAuthorize(MANAGE)
    public ResponseEntity<ProgrammeOption> createProgramme(@Valid @RequestBody CreateProgrammeRequest request) {
        ProgrammeOption created = service.createProgramme(request);
        return ResponseEntity.created(URI.create("/api/v1/academic-structure/programmes/" + created.id())).body(created);
    }

    @Operation(summary = "Rename a programme (filière) of the caller's school")
    @PutMapping("/programmes/{id}")
    @PreAuthorize(MANAGE)
    public ProgrammeOption updateProgramme(@PathVariable Long id, @Valid @RequestBody UpdateProgrammeRequest request) {
        return service.updateProgramme(id, request);
    }

    @Operation(summary = "Delete an unused programme (filière) of the caller's school")
    @DeleteMapping("/programmes/{id}")
    @PreAuthorize(MANAGE)
    public ResponseEntity<Void> deleteProgramme(@PathVariable Long id) {
        service.deleteProgramme(id);
        return ResponseEntity.noContent().build();
    }

    // ---- Specialisations

    @Operation(summary = "Create a specialisation (spécialité) within a programme of the caller's school")
    @PostMapping("/specialisations")
    @PreAuthorize(MANAGE)
    public ResponseEntity<SpecialisationOption> createSpecialisation(
        @Valid @RequestBody CreateSpecialisationRequest request) {
        SpecialisationOption created = service.createSpecialisation(request);
        return ResponseEntity.created(URI.create("/api/v1/academic-structure/specialisations/" + created.id()))
            .body(created);
    }

    @Operation(summary = "Update a specialisation (spécialité) of the caller's school")
    @PutMapping("/specialisations/{id}")
    @PreAuthorize(MANAGE)
    public SpecialisationOption updateSpecialisation(@PathVariable Long id,
                                                     @Valid @RequestBody CreateSpecialisationRequest request) {
        return service.updateSpecialisation(id, request);
    }

    @Operation(summary = "Delete an unused specialisation (spécialité) of the caller's school")
    @DeleteMapping("/specialisations/{id}")
    @PreAuthorize(MANAGE)
    public ResponseEntity<Void> deleteSpecialisation(@PathVariable Long id) {
        service.deleteSpecialisation(id);
        return ResponseEntity.noContent().build();
    }

    // ---- Levels

    @Operation(summary = "Create an academic level in the caller's school")
    @PostMapping("/levels")
    @PreAuthorize(MANAGE)
    public ResponseEntity<LevelOption> createLevel(@Valid @RequestBody CreateLevelRequest request) {
        LevelOption created = service.createLevel(request);
        return ResponseEntity.created(URI.create("/api/v1/academic-structure/levels/" + created.id())).body(created);
    }

    @Operation(summary = "Update an academic level of the caller's school")
    @PutMapping("/levels/{id}")
    @PreAuthorize(MANAGE)
    public LevelOption updateLevel(@PathVariable Long id, @Valid @RequestBody UpdateLevelRequest request) {
        return service.updateLevel(id, request);
    }

    @Operation(summary = "Delete an unused academic level of the caller's school")
    @DeleteMapping("/levels/{id}")
    @PreAuthorize(MANAGE)
    public ResponseEntity<Void> deleteLevel(@PathVariable Long id) {
        service.deleteLevel(id);
        return ResponseEntity.noContent().build();
    }

    // ---- Curriculum semesters (S1 to S10, two per level)

    @Operation(summary = "Rename a curriculum semester of the caller's school")
    @PutMapping("/curriculum-semesters/{id}")
    @PreAuthorize(MANAGE)
    public CurriculumSemesterOption updateCurriculumSemester(@PathVariable Long id,
                                                             @Valid @RequestBody UpdateCurriculumSemesterRequest request) {
        return service.updateCurriculumSemester(id, request);
    }

    // ---- Cohorts (classes)

    @Operation(summary = "Create a cohort (class group) linked to a cycle, programme, level and optional specialisation")
    @PostMapping("/cohorts")
    @PreAuthorize(MANAGE)
    public ResponseEntity<CohortResponse> createCohort(@Valid @RequestBody CreateCohortRequest request) {
        CohortResponse created = service.createCohort(request);
        return ResponseEntity.created(URI.create("/api/v1/academic-structure/cohorts/" + created.id())).body(created);
    }

    @Operation(summary = "Update a cohort (class group) of the caller's school")
    @PutMapping("/cohorts/{id}")
    @PreAuthorize(MANAGE)
    public CohortResponse updateCohort(@PathVariable Long id, @Valid @RequestBody CreateCohortRequest request) {
        return service.updateCohort(id, request);
    }

    @Operation(summary = "Delete an unused cohort (class group) of the caller's school")
    @DeleteMapping("/cohorts/{id}")
    @PreAuthorize(MANAGE)
    public ResponseEntity<Void> deleteCohort(@PathVariable Long id) {
        service.deleteCohort(id);
        return ResponseEntity.noContent().build();
    }
}
