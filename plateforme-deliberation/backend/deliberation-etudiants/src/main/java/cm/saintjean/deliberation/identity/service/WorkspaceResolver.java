package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.identity.dto.Workspace;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.RoleCode;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/** Builds the workspaces of a user: one per role held, in role priority order (A1). */
final class WorkspaceResolver {

    private WorkspaceResolver() {
    }

    static List<Workspace> of(Collection<String> roleCodes, ClientType client) {
        List<Workspace> workspaces = new ArrayList<>();
        for (RoleCode role : RoleCode.values()) {
            boolean held = roleCodes.stream().anyMatch(code -> role.name().equalsIgnoreCase(code));
            if (held) {
                workspaces.add(new Workspace(role.name(), role.getClient().name(), role.getDashboardPath(),
                    role.getMenu(), client != null && role.getClient() == client));
            }
        }
        return workspaces;
    }
}
