package cm.saintjean.deliberation.deliberation.controller;

import cm.saintjean.deliberation.audit.dto.AuditEntryResponse;
import cm.saintjean.deliberation.deliberation.dto.CohortOptionResponse;
import cm.saintjean.deliberation.deliberation.dto.DeliberationResponse;
import cm.saintjean.deliberation.deliberation.dto.EligibleJuryUserResponse;
import cm.saintjean.deliberation.deliberation.dto.OpenDeliberationRequest;
import cm.saintjean.deliberation.deliberation.dto.UpdateJuryRequest;
import cm.saintjean.deliberation.deliberation.service.DeliberationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Deliberation sessions and jury appointment (PB-28, UC-13, SFR-25).
 * Protected by permissions (never role names) and scoped to the caller's school(s).
 */
@RestController
@RequestMapping("/api/v1/deliberations")
@Tag(name = "Deliberations")
public class DeliberationController {

    private static final String OPEN = "hasAuthority('OPEN_DELIBERATION')";
    private static final String READ =
        "hasAnyAuthority('OPEN_DELIBERATION', 'VIEW_STUDENT_FILE', 'VIEW_STATISTICS', 'VIEW_AUDIT')";
    private static final String READ_HISTORY = "hasAnyAuthority('OPEN_DELIBERATION', 'VIEW_AUDIT')";

    private final DeliberationService service;

    public DeliberationController(DeliberationService service) {
        this.service = service;
    }

    @Operation(summary = "List deliberation sessions of the caller's school(s), optionally filtered by academic year")
    @GetMapping
    @PreAuthorize(READ)
    public List<DeliberationResponse> list(@RequestParam(required = false) Long anneeAcademiqueId) {
        return service.list(anneeAcademiqueId);
    }

    @Operation(summary = "List cohorts (class groups) of the caller's school(s) with session and active rule status")
    @GetMapping("/cohorts")
    @PreAuthorize(OPEN)
    public List<CohortOptionResponse> listCohorts(@RequestParam Long anneeAcademiqueId) {
        return service.listCohorts(anneeAcademiqueId);
    }

    @Operation(summary = "List active jury users of the caller's school(s), optionally narrowed to a cohort's school")
    @GetMapping("/eligible-jury")
    @PreAuthorize(OPEN)
    public List<EligibleJuryUserResponse> listEligibleJury(@RequestParam(required = false) Long classeId) {
        return service.listEligibleJuryUsers(classeId);
    }

    @Operation(summary = "Get one deliberation session")
    @GetMapping("/{id}")
    @PreAuthorize(READ)
    public DeliberationResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @Operation(summary = "Audit history of a deliberation session")
    @GetMapping("/{id}/history")
    @PreAuthorize(READ_HISTORY)
    public List<AuditEntryResponse> history(@PathVariable Long id) {
        return service.history(id);
    }

    @Operation(summary = "Open a deliberation session for a cohort and appoint its jury (A13)",
        description = "Creates the session with status OUVERTE linked to the active progression rule version. "
            + "Refuses closed/planned years (422), duplicate cohort sessions (409), missing active rule (422), "
            + "or invalid/cross-school jury members (422).")
    @PostMapping
    @PreAuthorize(OPEN)
    public ResponseEntity<DeliberationResponse> open(@Valid @RequestBody OpenDeliberationRequest request) {
        DeliberationResponse created = service.openSession(request);
        return ResponseEntity.created(URI.create("/api/v1/deliberations/" + created.id())).body(created);
    }

    @Operation(summary = "Replace the jury of an OUVERTE deliberation session")
    @PutMapping("/{id}/jury")
    @PreAuthorize(OPEN)
    public DeliberationResponse updateJury(@PathVariable Long id, @Valid @RequestBody UpdateJuryRequest request) {
        return service.updateJury(id, request);
    }
}
