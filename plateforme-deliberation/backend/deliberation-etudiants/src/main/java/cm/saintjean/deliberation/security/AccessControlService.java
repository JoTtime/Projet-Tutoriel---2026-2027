package cm.saintjean.deliberation.security;

import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import java.util.Arrays;
import java.util.Collection;
import org.springframework.stereotype.Service;

/**
 * The one place that answers "may this user do that?" (PB-02). Only permissions count, never role names: which
 * role holds which permission is data (table role_permission), read again on every request.
 * On an operation: {@code @PreAuthorize("@access.can('MANAGE_USERS')")}. Several names mean "at least one of them".
 */
@Service("access")
public class AccessControlService {

    /** True when the signed-in user holds at least one of the permissions; false when nobody is signed in. */
    public boolean can(Permission... anyOf) {
        return CurrentUser.get()
            .map(user -> Arrays.stream(anyOf).anyMatch(permission -> user.getPermissions().contains(permission.name())))
            .orElse(false);
    }

    /** True when one of the roles of this account (not necessarily the signed-in one) gives the permission. */
    public boolean holds(Utilisateur user, Permission permission) {
        return anyGives(user.getRoles(), permission);
    }

    /** True when one of these roles gives the permission. */
    public static boolean anyGives(Collection<Role> roles, Permission permission) {
        return roles.stream().anyMatch(role -> role.getPermissions().contains(permission.name()));
    }
}
