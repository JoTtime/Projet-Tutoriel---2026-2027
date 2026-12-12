package cm.saintjean.deliberation.identity.dto;

import java.time.Instant;
import java.util.List;

/** A user as returned by the API. The password hash is never exposed. */
public record UserResponse(
    Long id,
    String login,
    String nom,
    String prenom,
    String email,
    boolean actif,
    List<String> roles,
    List<String> ecoles,
    Instant creeLe,
    Instant derniereConnexion,
    boolean doitChangerMdp) {
}
