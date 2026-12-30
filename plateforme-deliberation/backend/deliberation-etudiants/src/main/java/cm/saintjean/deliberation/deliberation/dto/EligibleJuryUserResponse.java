package cm.saintjean.deliberation.deliberation.dto;

import java.util.List;

/** Active user of the school eligible to sit on a jury (and whether they can chair a session). */
public record EligibleJuryUserResponse(
    Long id,
    String nom,
    String prenom,
    String email,
    List<String> roles,
    boolean canChair
) {
}
