package cm.saintjean.deliberation.identity.dto;

/** A permission that can be ticked for a role, with the group it is shown in. */
public record PermissionResponse(String code, String domaine) {
}
