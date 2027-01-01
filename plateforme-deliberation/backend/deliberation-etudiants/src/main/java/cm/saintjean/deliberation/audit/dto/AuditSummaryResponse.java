package cm.saintjean.deliberation.audit.dto;

import java.util.List;

/**
 * Summary figures and 30-day activity breakdown for the Auditor dashboard and audit log KPI tiles (PB-06).
 */
public record AuditSummaryResponse(
    long total,
    long last7Days,
    long sensitiveCount,
    long securityViolations,
    long activeActors,
    List<Long> perDay,
    List<ActionCount> byAction,
    List<String> actions,
    List<String> entities,
    List<AuditLogRecordResponse> recentSensitive) {

    public record ActionCount(String action, long count) {
    }
}
