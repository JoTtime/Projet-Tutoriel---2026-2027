package cm.saintjean.deliberation.deliberation.dto;

import cm.saintjean.deliberation.deliberation.entity.StatutDeliberation;
import java.time.Instant;
import java.util.List;

/** Full view of a deliberation session with its locked rule version and appointed jury. */
public record DeliberationResponse(
    Long id,
    Long anneeAcademiqueId,
    String anneeLibelle,
    String ecoleCode,
    Long cycleId,
    String cycleCode,
    String cycleLibelle,
    Long filiereId,
    String filiereLibelle,
    String specialiteLibelle,
    Long classeId,
    String classeLibelle,
    int niveau,
    StatutDeliberation statut,
    RuleSummaryResponse regle,
    JuryMemberResponse president,
    List<JuryMemberResponse> membres,
    String creePar,
    Instant creeLe
) {
}
