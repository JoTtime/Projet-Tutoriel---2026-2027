package cm.saintjean.deliberation.academic.dto;

import cm.saintjean.deliberation.academic.entity.StatutAnnee;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Open (OUVERTE), close (CLOTUREE) or archive (ARCHIVEE) a year. A reason is required to close or archive. */
public record ChangeYearStatusRequest(
    @NotNull(message = "statut is required (OUVERTE, CLOTUREE or ARCHIVEE)")
    StatutAnnee statut,

    @Size(max = 1000, message = "motif is too long (1000 maximum)")
    String motif) {
}
