package cm.saintjean.deliberation.identity.dto;

import cm.saintjean.deliberation.security.Permission;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.Set;

/**
 * A new role. It has no school on purpose: the server takes it from the account of the signed-in person, so nobody
 * can create a role for another school.
 */
public record CreateRoleRequest(
    @NotBlank(message = "The name of the role is required")
    @Size(max = 100, message = "The name of the role has 100 characters at most")
    String libelle,
    @NotEmpty(message = "Choose at least one permission")
    Set<Permission> permissions) {
}
