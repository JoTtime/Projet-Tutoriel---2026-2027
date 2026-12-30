package cm.saintjean.deliberation.deliberation.dto;

/** Summary of an active progression rule version. */
public record RuleSummaryResponse(
    Long id,
    String code,
    int version,
    String libelle
) {
}
