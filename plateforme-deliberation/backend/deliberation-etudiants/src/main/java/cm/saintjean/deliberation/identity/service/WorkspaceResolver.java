package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.identity.dto.Workspace;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.Role;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * What the roles of a user open (A1): the applications, the home page, the menu and one workspace per role.
 * Everything comes from the table {@code role}: no role is known by its name here.
 */
final class WorkspaceResolver {

    /** Page of a user whose roles do not work on the application used. */
    static final String DEFAULT_PAGE = "/profile";

    static final Comparator<Role> BY_PRIORITY =
        Comparator.comparingInt(Role::getPriorite).thenComparing(Role::getCode);

    private WorkspaceResolver() {
    }

    /** One workspace per role held, in priority order. */
    static List<Workspace> of(Collection<Role> roles, ClientType client) {
        return roles.stream()
            .sorted(BY_PRIORITY)
            .map(role -> new Workspace(role.getCode(), role.getClient().name(), role.getPageAccueil(),
                role.getMenu(), role.getClient() == client))
            .toList();
    }

    /** The first role by priority that works on this application. */
    static Optional<Role> primary(Collection<Role> roles, ClientType client) {
        return roles.stream().filter(role -> role.getClient() == client).min(BY_PRIORITY);
    }

    /** The first role by priority, whatever its application. */
    static Optional<Role> primary(Collection<Role> roles) {
        return roles.stream().min(BY_PRIORITY);
    }

    /** Applications a person may sign in from: those of all the roles held (A1, allowedClients). */
    static Set<ClientType> allowedClients(Collection<Role> roles) {
        Set<ClientType> clients = EnumSet.noneOf(ClientType.class);
        roles.forEach(role -> clients.add(role.getClient()));
        return clients;
    }
}
