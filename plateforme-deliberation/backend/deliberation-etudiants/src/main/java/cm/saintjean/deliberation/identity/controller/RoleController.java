package cm.saintjean.deliberation.identity.controller;

import cm.saintjean.deliberation.identity.dto.CreateRoleRequest;
import cm.saintjean.deliberation.identity.dto.PermissionResponse;
import cm.saintjean.deliberation.identity.dto.RoleResponse;
import cm.saintjean.deliberation.identity.dto.UpdateRoleRequest;
import cm.saintjean.deliberation.identity.dto.UpdateStatusRequest;
import cm.saintjean.deliberation.identity.service.RoleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Roles and their permissions (PB-63): data managed from the application, never code. */
@RestController
@RequestMapping("/api/v1/roles")
@PreAuthorize("@access.can('MANAGE_ROLES')")
@Tag(name = "Roles", description = "Roles and the permissions they give")
public class RoleController {

    private final RoleService roleService;

    public RoleController(RoleService roleService) {
        this.roleService = roleService;
    }

    @Operation(summary = "List the roles",
        description = "The shared roles and those of the schools of the signed-in user. Also used by the user form.")
    @GetMapping
    @PreAuthorize("@access.can('MANAGE_ROLES', 'MANAGE_USERS')")
    public List<RoleResponse> list() {
        return roleService.list();
    }

    @Operation(summary = "List the permissions", description = "With the ones the signed-in person may give to a role.")
    @GetMapping("/permissions")
    public List<PermissionResponse> permissions() {
        return roleService.permissions();
    }

    @Operation(summary = "Create a role",
        description = "A default role, shared by every school, when the signed-in person manages them all; otherwise a role of "
            + "his or her school. The school comes from the account, never from the request.")
    @PostMapping
    public ResponseEntity<RoleResponse> create(@Valid @RequestBody CreateRoleRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(roleService.create(request));
    }

    @Operation(summary = "Rename a role and choose its permissions")
    @PutMapping("/{id}")
    public RoleResponse update(@PathVariable Long id, @Valid @RequestBody UpdateRoleRequest request) {
        return roleService.update(id, request);
    }

    @Operation(summary = "Activate or deactivate a role",
        description = "A deactivated role gives no permission and can no longer be given to anyone.")
    @PatchMapping("/{id}/status")
    public RoleResponse updateStatus(@PathVariable Long id, @Valid @RequestBody UpdateStatusRequest request) {
        return roleService.setActive(id, request.actif());
    }

    @Operation(summary = "Delete a role", description = "Refused (409) while an account holds it.")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        roleService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
