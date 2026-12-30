package cm.saintjean.deliberation.identity.dto;

import cm.saintjean.deliberation.security.Permission;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.Set;

/** New name and permissions of a role. Its code and its school never change. */
public record UpdateRoleRequest(
    @NotBlank(message = "The name of the role is required")
    @Size(max = 100, message = "The name of the role has 100 characters at most")
    String libelle,
    @NotEmpty(message = "Choose at least one permission")
    Set<Permission> permissions) {
}
