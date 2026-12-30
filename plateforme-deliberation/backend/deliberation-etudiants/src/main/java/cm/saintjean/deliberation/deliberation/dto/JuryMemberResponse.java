package cm.saintjean.deliberation.deliberation.dto;

import cm.saintjean.deliberation.deliberation.entity.RoleJury;
import java.time.Instant;

/** Appointed chair or member of a deliberation session. */
public record JuryMemberResponse(
    Long utilisateurId,
    String nom,
    String prenom,
    String email,
    RoleJury roleJury,
    Instant designeLe
) {
}
