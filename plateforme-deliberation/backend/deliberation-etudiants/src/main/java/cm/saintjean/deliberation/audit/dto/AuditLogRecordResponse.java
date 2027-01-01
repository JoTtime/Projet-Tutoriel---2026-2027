package cm.saintjean.deliberation.audit.dto;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Full read-only audit log entry returned by the audit journal API (PB-06).
 * Includes both computed scalar field diffs and the full before/after JSON snapshots.
 */
public record AuditLogRecordResponse(
    Long id,
    Instant date,
    String entite,
    Long entiteId,
    String action,
    String auteur,
    String auteurLogin,
    String ecoleCode,
    String adresseIp,
    String motif,
    boolean sensible,
    List<AuditEntryResponse.Change> changements,
    Map<String, Object> avant,
    Map<String, Object> apres) {
}
