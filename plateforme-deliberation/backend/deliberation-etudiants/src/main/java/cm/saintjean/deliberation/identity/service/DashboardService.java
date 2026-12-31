package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.identity.dto.DashboardResponse;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.repository.RoleRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.security.AccessControlService;
import cm.saintjean.deliberation.security.CurrentUser;
import cm.saintjean.deliberation.security.Permission;
import cm.saintjean.deliberation.security.UserPrincipal;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Role-based dashboard. The backend cannot redirect a web or mobile screen, so it tells the client
 * where to go (dashboardPath), what to show (menu, workspaces of all the roles) and gives the real
 * figures it has. Only the people who manage the accounts have figures for now; the other dashboards get
 * theirs as their modules are built. These figures cover the accounts of the person's own schools.
 */
@Service
public class DashboardService {

    private final UtilisateurRepository users;
    private final RoleRepository roles;
    private final AdminScope scope;
    private final AccessControlService access;

    public DashboardService(UtilisateurRepository users, RoleRepository roles, AdminScope scope,
                            AccessControlService access) {
        this.users = users;
        this.roles = roles;
        this.scope = scope;
        this.access = access;
    }

    @Transactional(readOnly = true)
    public DashboardResponse forCurrentUser(ClientType client) {
        UserPrincipal principal = CurrentUser.require();
        List<String> roleCodes = principal.getRoleCodes();
        List<Role> allRoles = roles.findAll().stream().sorted(WorkspaceResolver.BY_PRIORITY).toList();
        List<Role> held = allRoles.stream().filter(role -> roleCodes.contains(role.getCode())).toList();
        Role primary = WorkspaceResolver.primary(held, client)
            .or(() -> WorkspaceResolver.primary(held)).orElse(null);

        Map<String, Object> stats = new LinkedHashMap<>();
        if (access.can(Permission.MANAGE_USERS)) {
            stats.putAll(accountStats(allRoles));
        }

        return new DashboardResponse(
            primary != null ? primary.getCode() : null,
            roleCodes,
            primary != null ? primary.getPageAccueil() : WorkspaceResolver.DEFAULT_PAGE,
            primary != null ? primary.getMenu() : List.of(),
            stats,
            WorkspaceResolver.of(held, client));
    }

    /** Accounts of the schools of the signed-in user (A3: nobody sees the accounts of another school). */
    private Map<String, Object> accountStats(List<Role> allRoles) {
        Set<Long> schoolIds = scope.schoolIds();
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalUsers", users.countInSchools(schoolIds));
        stats.put("activeUsers", users.countActiveInSchools(schoolIds, true));
        stats.put("inactiveUsers", users.countActiveInSchools(schoolIds, false));
        stats.put("neverSignedIn", users.countNeverSignedInInSchools(schoolIds));
        Map<String, Long> perRole = new LinkedHashMap<>();
        for (Role role : allRoles.stream().filter(role -> RoleService.visible(role, schoolIds)).toList()) {
            perRole.put(role.getCode(), users.countByRoleInSchools(role.getCode(), schoolIds));
        }
        stats.put("usersPerRole", perRole);
        stats.put("schools", scope.schools().stream()
            .sorted(Comparator.comparing(Ecole::getCode))
            .map(s -> Map.of("code", s.getCode(), "name", s.getLibelle()))
            .toList());
        return stats;
    }
}
