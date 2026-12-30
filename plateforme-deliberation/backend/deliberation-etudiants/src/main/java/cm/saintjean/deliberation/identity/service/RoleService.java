package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.identity.dto.PermissionResponse;
import cm.saintjean.deliberation.identity.dto.RoleResponse;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.repository.RoleRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.security.Permission;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Roles managed from the application (PB-63). A role is shared by every school, or belongs to one school and is
 * invisible to the others. A shared role is only changed by someone who manages every school: the change reaches
 * them all.
 */
@Service
public class RoleService {

    private final RoleRepository roles;
    private final UtilisateurRepository users;
    private final EcoleRepository ecoles;
    private final AdminScope scope;

    public RoleService(RoleRepository roles, UtilisateurRepository users, EcoleRepository ecoles, AdminScope scope) {
        this.roles = roles;
        this.users = users;
        this.ecoles = ecoles;
        this.scope = scope;
    }

    /** The shared roles first, then those of the schools of the signed-in user. */
    @Transactional(readOnly = true)
    public List<RoleResponse> list() {
        Set<Long> schoolIds = scope.schoolIds();
        boolean everySchool = managesEverySchool(schoolIds);
        return roles.findAll().stream()
            .filter(role -> visible(role, schoolIds))
            .sorted(Comparator.comparing((Role role) -> role.getEcole() != null)
                .thenComparing(WorkspaceResolver.BY_PRIORITY))
            .map(role -> toResponse(role, schoolIds, everySchool))
            .toList();
    }

    public List<PermissionResponse> permissions() {
        return Arrays.stream(Permission.values())
            .map(permission -> new PermissionResponse(permission.name(), permission.getArea().name()))
            .toList();
    }

    // ------------------------------------------------------------------ helpers

    private boolean managesEverySchool(Set<Long> schoolIds) {
        return schoolIds.size() == ecoles.count();
    }

    private static boolean visible(Role role, Set<Long> schoolIds) {
        return role.getEcole() == null || schoolIds.contains(role.getEcole().getId());
    }

    private RoleResponse toResponse(Role role, Set<Long> schoolIds, boolean everySchool) {
        return new RoleResponse(role.getId(), role.getCode(), role.getLibelle(), role.getClient().name(),
            role.isActif(), role.getEcole() == null ? null : role.getEcole().getCode(),
            role.getTickedPermissions().stream().sorted().toList(),
            users.countByRoleInSchools(role.getCode(), schoolIds),
            role.getEcole() != null || everySchool);
    }
}
