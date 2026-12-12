package cm.saintjean.deliberation.security;

import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.entity.RoleCode;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

/**
 * The authenticated user as seen by Spring Security. Role code ADMIN becomes authority ROLE_ADMIN
 * (the Jury Chair also gets ROLE_JURY), and every permission of the roles (Table 7, data of the
 * table role_permission) becomes an authority of the same name, for hasAuthority('MANAGE_USERS').
 */
public class UserPrincipal implements UserDetails {

    private final Long id;
    private final String login;
    private final String passwordHash;
    private final boolean enabled;
    private final boolean nonLocked;
    private final List<String> roleCodes;
    private final Set<String> permissions;
    private final int tokenVersion;
    private final boolean mustChangePassword;
    private final List<GrantedAuthority> authorities;

    public UserPrincipal(Long id, String login, String passwordHash, boolean enabled, boolean nonLocked,
                         List<String> roleCodes, Collection<String> permissions, int tokenVersion,
                         boolean mustChangePassword) {
        this.id = id;
        this.login = login;
        this.passwordHash = passwordHash;
        this.enabled = enabled;
        this.nonLocked = nonLocked;
        this.roleCodes = List.copyOf(roleCodes);
        this.permissions = new TreeSet<>(permissions);
        this.tokenVersion = tokenVersion;
        this.mustChangePassword = mustChangePassword;
        List<GrantedAuthority> granted = new ArrayList<>();
        for (String code : RoleCode.withImplied(roleCodes)) {
            granted.add(new SimpleGrantedAuthority("ROLE_" + code));
        }
        for (String permission : this.permissions) {
            granted.add(new SimpleGrantedAuthority(permission));
        }
        this.authorities = List.copyOf(granted);
    }

    public static UserPrincipal from(Utilisateur user) {
        Set<String> permissions = new TreeSet<>();
        for (Role role : user.getRoles()) {
            permissions.addAll(role.getPermissions());
        }
        return new UserPrincipal(user.getId(), user.getLogin(), user.getMotDePasse(), user.isActif(),
            !user.isLocked(Instant.now()), user.roleCodes(), permissions, user.getVersionJeton(),
            user.isDoitChangerMdp());
    }

    public Long getId() {
        return id;
    }

    public List<String> getRoleCodes() {
        return roleCodes;
    }

    public Set<String> getPermissions() {
        return permissions;
    }

    /** Value the tokens of this user must carry; a password change raises it and so revokes the older tokens. */
    public int getTokenVersion() {
        return tokenVersion;
    }

    /** True while the user still has the temporary password of a new or reset account (A1). */
    public boolean isMustChangePassword() {
        return mustChangePassword;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return authorities;
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    @Override
    public String getUsername() {
        return login;
    }

    @Override
    public boolean isAccountNonLocked() {
        return nonLocked;
    }

    @Override
    public boolean isEnabled() {
        return enabled;
    }
}
