package cm.saintjean.deliberation.identity.dto;

/**
 * A permission of the platform, with the group it is shown in.
 *
 * @param accordable true when the signed-in person may give it to a role
 */
public record PermissionResponse(String code, String domaine, boolean accordable) {
}
