package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.identity.dto.DashboardResponse;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.RoleCode;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.security.CurrentUser;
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
 * figures it has. Only the administrator has figures for now; the other dashboards get theirs as
 * their modules are built. The figures of an administrator cover the accounts of his or her own schools.
 */
@Service
public class DashboardService {

    private final UtilisateurRepository users;
    private final AdminScope scope;

    public DashboardService(UtilisateurRepository users, AdminScope scope) {
        this.users = users;
        this.scope = scope;
    }

    @Transactional(readOnly = true)
    public DashboardResponse forCurrentUser(ClientType client) {
        UserPrincipal principal = CurrentUser.require();
        List<String> roleCodes = principal.getRoleCodes();
        RoleCode primary = (client != null ? RoleCode.primary(roleCodes, client) : RoleCode.primary(roleCodes))
            .or(() -> RoleCode.primary(roleCodes)).orElse(null);

        Map<String, Object> stats = new LinkedHashMap<>();
        if (roleCodes.contains(RoleCode.ADMIN.name())) {
            stats.putAll(adminStats());
        }

        return new DashboardResponse(
            primary != null ? primary.name() : null,
            roleCodes,
            primary != null ? primary.getDashboardPath() : "/profile",
            primary != null ? primary.getMenu() : List.of(),
            stats,
            WorkspaceResolver.of(roleCodes, client));
    }

    /** Accounts of the schools of the administrator (A3: an administrator only sees his or her own schools). */
    private Map<String, Object> adminStats() {
        Set<Long> schoolIds = scope.schoolIds();
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalUsers", users.countInSchools(schoolIds));
        stats.put("activeUsers", users.countActiveInSchools(schoolIds, true));
        stats.put("inactiveUsers", users.countActiveInSchools(schoolIds, false));
        stats.put("neverSignedIn", users.countNeverSignedInInSchools(schoolIds));
        Map<String, Long> perRole = new LinkedHashMap<>();
        for (RoleCode code : RoleCode.values()) {
            perRole.put(code.name(), users.countByRoleInSchools(code.name(), schoolIds));
        }
        stats.put("usersPerRole", perRole);
        stats.put("schools", scope.schools().stream()
            .sorted(Comparator.comparing(Ecole::getCode))
            .map(s -> Map.of("code", s.getCode(), "name", s.getLibelle()))
            .toList());
        return stats;
    }
}
