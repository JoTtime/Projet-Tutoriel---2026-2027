package cm.saintjean.deliberation.identity.controller;

import cm.saintjean.deliberation.identity.dto.PermissionResponse;
import cm.saintjean.deliberation.identity.dto.RoleResponse;
import cm.saintjean.deliberation.identity.service.RoleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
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

    @Operation(summary = "List the permissions that can be ticked for a role")
    @GetMapping("/permissions")
    public List<PermissionResponse> permissions() {
        return roleService.permissions();
    }
}
