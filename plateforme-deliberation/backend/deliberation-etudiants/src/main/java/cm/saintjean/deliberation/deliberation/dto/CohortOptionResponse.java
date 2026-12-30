package cm.saintjean.deliberation.deliberation.dto;

import cm.saintjean.deliberation.deliberation.entity.StatutDeliberation;

/** Cohort (class group) option shown in the Open Session dialog, enriched with session and rule state. */
public record CohortOptionResponse(
    Long classeId,
    String classeLibelle,
    String ecoleCode,
    Long cycleId,
    String cycleCode,
    String cycleLibelle,
    Long filiereId,
    String filiereLibelle,
    String specialiteLibelle,
    int niveau,
    Long sessionId,
    StatutDeliberation sessionStatut,
    RuleSummaryResponse regleActive
) {
}
