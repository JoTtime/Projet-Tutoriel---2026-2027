package cm.saintjean.deliberation.audit.dto;

import java.time.Instant;
import java.util.List;

/**
 * One line of the audit log as shown to the Administrator or the Auditor: when, who, what, why,
 * and the values that changed (old and new), read from the snapshots stored with the line.
 */
public record AuditEntryResponse(
    Long id,
    Instant date,
    String entite,
    Long entiteId,
    String action,
    String auteur,
    String motif,
    List<Change> changements) {

    /** A value that changed: its name in the snapshot, the old value and the new one (null when absent). */
    public record Change(String champ, String avant, String apres) {
    }
}
