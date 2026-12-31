package cm.saintjean.deliberation.identity.dto;

import java.util.List;

/** A role as shown on the Roles page and in the user form. */
public record RoleResponse(
    Long id,
    String code,
    String libelle,
    /** Application the role works on: WEB or MOBILE. */
    String client,
    boolean actif,
    /** Code of the school that owns the role; null when every school shares it. */
    String ecole,
    List<String> permissions,
    /** Accounts that hold the role, in the schools of the signed-in user. */
    long utilisateurs,
    /** False when the signed-in user may only read the role (a shared role, without managing every school). */
    boolean modifiable) {
}
