package cm.saintjean.deliberation.identity.dto;

import cm.saintjean.deliberation.security.Permission;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.Set;

public record CreateRoleRequest(
    @NotBlank(message = "The name of the role is required")
    @Size(max = 100, message = "The name of the role has 100 characters at most")
    String libelle,
    /** Code of the school that owns the role; empty for a role shared by every school. */
    String ecole,
    @NotEmpty(message = "Choose at least one permission")
    Set<Permission> permissions) {
}
