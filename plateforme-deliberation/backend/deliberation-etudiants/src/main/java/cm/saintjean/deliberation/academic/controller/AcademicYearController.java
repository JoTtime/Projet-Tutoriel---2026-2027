package cm.saintjean.deliberation.academic.controller;

import cm.saintjean.deliberation.academic.dto.AcademicYearResponse;
import cm.saintjean.deliberation.academic.dto.ChangeYearStatusRequest;
import cm.saintjean.deliberation.academic.dto.CreateAcademicYearRequest;
import cm.saintjean.deliberation.academic.dto.UpdateAcademicYearRequest;
import cm.saintjean.deliberation.academic.dto.UpdateSemesterRequest;
import cm.saintjean.deliberation.academic.dto.YearContentResponse;
import cm.saintjean.deliberation.academic.service.AcademicYearDetailService;
import cm.saintjean.deliberation.academic.service.AcademicYearService;
import cm.saintjean.deliberation.audit.dto.AuditEntryResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Academic years (PB-10, F01, UC-04), shared by SJI and SJM. The permission VIEW_STATISTICS, held by every
 * role of Table 7, reads them; only the permission MANAGE_REFERENCE_DATA changes them.
 */
@RestController
@RequestMapping("/api/v1/academic-years")
@Tag(name = "Academic years")
public class AcademicYearController {

    private static final String READ = "@access.can('VIEW_STATISTICS', 'MANAGE_REFERENCE_DATA')";
    private static final String MANAGE = "@access.can('MANAGE_REFERENCE_DATA')";
    /** The history is part of the audit log. */
    private static final String READ_HISTORY = "@access.can('MANAGE_REFERENCE_DATA', 'VIEW_AUDIT')";

    private final AcademicYearService service;
    private final AcademicYearDetailService detail;

    public AcademicYearController(AcademicYearService service, AcademicYearDetailService detail) {
        this.service = service;
        this.detail = detail;
    }

    @Operation(summary = "List the academic years, the most recent first, with their two semesters")
    @GetMapping
    @PreAuthorize(READ)
    public List<AcademicYearResponse> list() {
        return service.list();
    }

    @Operation(summary = "The open academic year", description = "204 No Content when no year is open.")
    @GetMapping("/current")
    @PreAuthorize(READ)
    public ResponseEntity<AcademicYearResponse> current() {
        return service.current().map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }

    @Operation(summary = "Get one academic year")
    @GetMapping("/{id}")
    @PreAuthorize(READ)
    public AcademicYearResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @Operation(summary = "What a year holds",
        description = "Enrolments, classes, courses of its two semesters, current marks, and deliberations by status.")
    @GetMapping("/{id}/content")
    @PreAuthorize(READ)
    public YearContentResponse content(@PathVariable Long id) {
        return detail.content(id);
    }

    @Operation(summary = "History of a year and of its semesters",
        description = "Lines of the audit log, the newest first, with author, reason and the values that changed.")
    @GetMapping("/{id}/history")
    @PreAuthorize(READ_HISTORY)
    public List<AuditEntryResponse> history(@PathVariable Long id) {
        return detail.history(id);
    }

    @Operation(summary = "Create an academic year",
        description = "The year starts as PLANIFIEE with 'Semestre 1' (start of the year to the end of February) and "
            + "'Semestre 2' (1 March to the end of the year). Label like 2026-2027; the start date falls in the first "
            + "year of the label, the end date in the second. The year lasts 5 to 14 months, starts no earlier than "
            + "2000 and no later than next calendar year, and does not overlap another year. 409 if the label exists "
            + "or the dates overlap.")
    @PostMapping
    @PreAuthorize(MANAGE)
    public ResponseEntity<AcademicYearResponse> create(@Valid @RequestBody CreateAcademicYearRequest request) {
        AcademicYearResponse created = service.create(request);
        return ResponseEntity.created(URI.create("/api/v1/academic-years/" + created.id())).body(created);
    }

    @Operation(summary = "Edit a year and its semesters",
        description = "Only a PLANIFIEE or OUVERTE year (422 otherwise). The reason (motif) is required when the year is "
            + "open and is saved in the audit log. Semesters must fall inside the year and semester 2 must start after "
            + "semester 1 ends.")
    @PutMapping("/{id}")
    @PreAuthorize(MANAGE)
    public AcademicYearResponse update(@PathVariable Long id, @Valid @RequestBody UpdateAcademicYearRequest request) {
        return service.update(id, request);
    }

    @Operation(summary = "Edit one semester (rang 1 or 2)",
        description = "Same rules as the edit of the year: PLANIFIEE or OUVERTE year only, reason required if it is open.")
    @PatchMapping("/{id}/semesters/{rang}")
    @PreAuthorize(MANAGE)
    public AcademicYearResponse updateSemester(@PathVariable Long id, @PathVariable int rang,
                                               @Valid @RequestBody UpdateSemesterRequest request) {
        return service.updateSemester(id, rang, request);
    }

    @Operation(summary = "Delete a planned year that holds nothing",
        description = "Only a PLANIFIEE year with no enrolment, course, mark or deliberation (409 otherwise). "
            + "The deletion is written to the audit log with the optional reason.")
    @DeleteMapping("/{id}")
    @PreAuthorize(MANAGE)
    public ResponseEntity<Void> delete(@PathVariable Long id, @RequestParam(required = false) String motif) {
        service.delete(id, motif);
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Open, close or archive a year",
        description = "OUVERTE: from PLANIFIEE, from 30 days before its start until its end, with both semesters "
            + "dated and in chronological order; refused (409) while another year is open. CLOTUREE: from OUVERTE once "
            + "its end date is reached, or from PLANIFIEE for a year already over (past year); refused (422) while one "
            + "of its deliberations is not closed, and the response lists them. ARCHIVEE: from CLOTUREE. A reason is "
            + "required to close or archive. A closed or archived year is never reopened.")
    @PatchMapping("/{id}/status")
    @PreAuthorize(MANAGE)
    public AcademicYearResponse changeStatus(@PathVariable Long id, @Valid @RequestBody ChangeYearStatusRequest request) {
        return service.changeStatus(id, request);
    }
}
