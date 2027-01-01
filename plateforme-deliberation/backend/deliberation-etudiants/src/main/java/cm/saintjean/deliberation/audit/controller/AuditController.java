package cm.saintjean.deliberation.audit.controller;

import cm.saintjean.deliberation.audit.dto.AuditLogRecordResponse;
import cm.saintjean.deliberation.audit.dto.AuditSummaryResponse;
import cm.saintjean.deliberation.audit.service.AuditQueryService;
import cm.saintjean.deliberation.identity.dto.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Read-only audit journal API (PB-06).
 * Strictly append-only at the database level: no edit or delete endpoint exists.
 * Every operation requires VIEW_AUDIT and is scoped to the caller's schools.
 */
@RestController
@RequestMapping("/api/v1/audit")
@PreAuthorize("@access.can('VIEW_AUDIT')")
@Tag(name = "Audit log")
public class AuditController {

    private final AuditQueryService query;

    public AuditController(AuditQueryService query) {
        this.query = query;
    }

    @Operation(summary = "Search and page the read-only audit log",
        description = "Filters: q (text search on entity, action, actor, reason or snapshots), action, entite, "
            + "ecole (school code within caller's affiliations), from/to (ISO-8601 instants), sensitive (true: sensitive "
            + "and security events only). Paging: page (from 0), size (1 to 100).")
    @GetMapping
    public PageResponse<AuditLogRecordResponse> list(
        @RequestParam(required = false) String q,
        @RequestParam(required = false) String action,
        @RequestParam(required = false) String entite,
        @RequestParam(required = false) String ecole,
        @RequestParam(required = false) Instant from,
        @RequestParam(required = false) Instant to,
        @RequestParam(required = false) Boolean sensitive,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "25") int size) {
        return query.search(q, action, entite, ecole, from, to, sensitive, page, size);
    }

    @Operation(summary = "Summary figures and 30-day activity for the audit dashboard")
    @GetMapping("/summary")
    public AuditSummaryResponse summary(@RequestParam(required = false) String ecole) {
        return query.summary(ecole);
    }

    @Operation(summary = "Get one audit log entry by id (404 when outside caller's schools)")
    @GetMapping("/{id}")
    public AuditLogRecordResponse get(@PathVariable Long id) {
        return query.get(id);
    }

    @Operation(summary = "Export the filtered audit log as a UTF-8 CSV file")
    @GetMapping("/export")
    public ResponseEntity<byte[]> exportCsv(
        @RequestParam(required = false) String q,
        @RequestParam(required = false) String action,
        @RequestParam(required = false) String entite,
        @RequestParam(required = false) String ecole,
        @RequestParam(required = false) Instant from,
        @RequestParam(required = false) Instant to,
        @RequestParam(required = false) Boolean sensitive) {
        byte[] content = ("\uFEFF" + query.exportCsv(q, action, entite, ecole, from, to, sensitive))
            .getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION,
                ContentDisposition.attachment().filename("audit-log.csv").build().toString())
            .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
            .body(content);
    }
}
