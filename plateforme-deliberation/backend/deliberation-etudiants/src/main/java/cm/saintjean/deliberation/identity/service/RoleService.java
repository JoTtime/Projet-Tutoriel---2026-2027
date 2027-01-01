package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.exception.ConflictException;
import cm.saintjean.deliberation.exception.NotFoundException;
import cm.saintjean.deliberation.identity.dto.CreateRoleRequest;
import cm.saintjean.deliberation.identity.dto.PermissionResponse;
import cm.saintjean.deliberation.identity.dto.RoleResponse;
import cm.saintjean.deliberation.identity.dto.UpdateRoleRequest;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.repository.RoleRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.security.AccessControlService;
import cm.saintjean.deliberation.security.CurrentUser;
import cm.saintjean.deliberation.security.Permission;
import java.text.Normalizer;
import java.util.Arrays;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Roles managed from the application (PB-63). A role is shared by every school, or belongs to one school and is
 * invisible to the others. A shared role is only changed by someone who manages every school: the change reaches
 * them all.
 * Someone who manages a single school cannot give himself or herself more power: his or her own role is read-only,
 * and the administration permissions he or she does not hold cannot be given.
 */
@Service
public class RoleService {

    private static final String ENTITY = "Role";

    /** A role created here works on the web app, which builds its menu from the permissions. */
    private static final String WEB_HOME = "/";

    /** Not the id of anyone: every account is counted. */
    private static final Long NOBODY = 0L;

    private final RoleRepository roles;
    private final UtilisateurRepository users;
    private final AdminScope scope;
    private final AuditService audit;

    public RoleService(RoleRepository roles, UtilisateurRepository users, AdminScope scope, AuditService audit) {
        this.audit = audit;
        this.roles = roles;
        this.users = users;
        this.scope = scope;
    }

    /** The shared roles first, then those of the schools of the signed-in user. */
    @Transactional(readOnly = true)
    public List<RoleResponse> list() {
        Set<Long> schoolIds = scope.schoolIds();
        boolean everySchool = scope.managesEverySchool();
        return roles.findAll().stream()
            .filter(role -> visible(role, schoolIds))
            .sorted(Comparator.comparing((Role role) -> role.getEcole() != null)
                .thenComparing(WorkspaceResolver.BY_PRIORITY))
            .map(role -> toResponse(role, schoolIds, everySchool))
            .toList();
    }

    @Transactional(readOnly = true)
    public List<PermissionResponse> permissions() {
        boolean everySchool = scope.managesEverySchool();
        return Arrays.stream(Permission.values())
            .map(permission -> new PermissionResponse(permission.name(), permission.getArea().name(),
                everySchool || mayGive(permission)))
            .toList();
    }

    @Transactional
    public RoleResponse create(CreateRoleRequest request) {
        Ecole school = schoolOfNewRole();
        String name = request.libelle().trim();
        assertNameFree(name, school, null);
        assertMayGive(request.permissions(), Set.of());

        Role role = roles.save(new Role(freeCode(name), name, school, ClientType.WEB, WEB_HOME, names(request.permissions())));
        log(role, "CREATE", null, snapshot(role));
        return toResponse(role);
    }

    @Transactional
    public RoleResponse update(Long id, UpdateRoleRequest request) {
        Role role = findChangeable(id);
        Map<String, Object> before = snapshot(role);
        String name = request.libelle().trim();
        assertNameFree(name, role.getEcole(), role);
        assertMayGive(request.permissions(), role.getTickedPermissions());

        boolean managedRoles = givesRoleManagement(role);
        role.setLibelle(name);
        role.setTickedPermissions(names(request.permissions()));
        roles.saveAndFlush(role);
        assertSomeoneManagesRoles(managedRoles, role);
        Map<String, Object> after = snapshot(role);
        if (!after.equals(before)) {
            log(role, "UPDATE", before, after);
        }
        return toResponse(role);
    }

    @Transactional
    public RoleResponse setActive(Long id, boolean actif) {
        Role role = findChangeable(id);
        if (role.isActif() != actif) {
            Map<String, Object> before = snapshot(role);
            boolean managedRoles = givesRoleManagement(role);
            role.setActif(actif);
            roles.saveAndFlush(role);
            assertSomeoneManagesRoles(managedRoles, role);
            log(role, actif ? "ACTIVATE" : "DEACTIVATE", before, snapshot(role));
        }
        return toResponse(role);
    }

    /** Only a role nobody holds can be deleted, whatever the school of the accounts. */
    @Transactional
    public void delete(Long id) {
        Role role = findChangeable(id);
        long holders = users.countByRoles_Code(role.getCode());
        if (holders > 0) {
            throw new ConflictException("The role '" + role.getLibelle() + "' is used by " + holders
                + (holders == 1 ? " account" : " accounts") + ": give them another role first, or deactivate this one");
        }
        Map<String, Object> before = snapshot(role);
        roles.delete(role);
        roles.flush();
        log(role, "DELETE", before, null);
    }

    /** Copies active school-owned roles of source into target, with fresh unique codes and audit entries (PB-64). */
    @Transactional
    public long copySchoolRoles(Ecole source, Ecole target) {
        List<Role> sourceRoles = roles.findAll().stream()
            .filter(role -> role.isActif() && role.getEcole() != null
                && role.getEcole().getId().equals(source.getId()))
            .sorted(Comparator.comparing(Role::getId))
            .toList();
        long copied = 0;
        for (Role original : sourceRoles) {
            Role copy = roles.saveAndFlush(new Role(
                freeCode(original.getLibelle()),
                original.getLibelle(),
                target,
                original.getClient(),
                original.getPageAccueil(),
                original.getTickedPermissions()));
            log(copy, "CREATE", null, snapshot(copy));
            copied++;
        }
        return copied;
    }

    // ------------------------------------------------------------------ helpers

    /** The role, only when the signed-in user sees it (otherwise 404) and may change it. */
    private Role findChangeable(Long id) {
        Role role = roles.findById(id)
            .filter(found -> visible(found, scope.schoolIds()))
            .orElseThrow(() -> new NotFoundException("Role " + id + " not found"));
        if (scope.managesEverySchool()) {
            return role;
        }
        if (role.getEcole() == null) {
            throw new BusinessException("A role shared by every school can only be changed by someone who manages every school");
        }
        if (isOwn(role)) {
            throw new BusinessException("You cannot change your own role: someone else has to do it");
        }
        return role;
    }

    /**
     * School that owns a new role, read from the account of the signed-in person: null (shared by every school) for
     * someone who manages them all, otherwise his or her school.
     */
    private Ecole schoolOfNewRole() {
        Set<Ecole> own = scope.schools();
        if (scope.managesEverySchool()) {
            return null;
        }
        if (own.size() != 1) {
            throw new BusinessException("Your account must belong to one school, or to every school, to create a role");
        }
        return own.iterator().next();
    }

    /** Only the permissions that are added are checked: a role keeps those it already has. */
    private void assertMayGive(Set<Permission> wanted, Collection<String> held) {
        if (scope.managesEverySchool()) {
            return;
        }
        Set<Permission> refused = EnumSet.copyOf(wanted);
        refused.removeIf(permission -> held.contains(permission.name()) || mayGive(permission));
        if (!refused.isEmpty()) {
            throw new BusinessException("You cannot give a permission that you do not have: " + refused);
        }
    }

    /** Within a school, the administration permissions are only given by someone who holds them. */
    private static boolean mayGive(Permission permission) {
        return permission.getArea() != Permission.Area.ADMINISTRATION
            || CurrentUser.require().getPermissions().contains(permission.name());
    }

    private static boolean isOwn(Role role) {
        return CurrentUser.require().getRoleCodes().contains(role.getCode());
    }

    /** Two roles that the same school can see never have the same name, whatever the case and the accents. */
    private void assertNameFree(String name, Ecole school, Role self) {
        String wanted = UserFileReader.normalize(name);
        boolean taken = roles.findAll().stream()
            .filter(other -> !other.equals(self))
            .filter(other -> school == null || other.getEcole() == null
                || other.getEcole().getId().equals(school.getId()))
            .anyMatch(other -> UserFileReader.normalize(other.getLibelle()).equals(wanted));
        if (taken) {
            throw new ConflictException("A role named '" + name + "' already exists");
        }
    }

    /** Code of a new role, made from its name ("Chef de département" gives CHEF_DE_DEPARTEMENT). It never changes. */
    private String freeCode(String name) {
        String base = Normalizer.normalize(name, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
            .toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "_").replaceAll("^_+|_+$", "");
        base = base.isEmpty() ? "ROLE" : base.substring(0, Math.min(base.length(), 26));
        String code = base;
        for (int n = 2; roles.findByCode(code).isPresent(); n++) {
            code = base + "_" + n;
        }
        return code;
    }

    private static List<String> names(Collection<Permission> permissions) {
        return permissions.stream().map(Permission::name).toList();
    }

    /** What is written in the audit log. */
    private static Map<String, Object> snapshot(Role role) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("code", role.getCode());
        values.put("libelle", role.getLibelle());
        values.put("ecole", role.getEcole() == null ? null : role.getEcole().getCode());
        values.put("actif", role.isActif());
        values.put("permissions", role.getTickedPermissions().stream().sorted().toList());
        return values;
    }

    private void log(Role role, String action, Map<String, Object> before, Map<String, Object> after) {
        audit.logInSchool(role.getEcole() == null ? null : role.getEcole().getId(), ENTITY, role.getId(), action,
            before, after, null);
    }

    private RoleResponse toResponse(Role role) {
        Set<Long> schoolIds = scope.schoolIds();
        return toResponse(role, schoolIds, scope.managesEverySchool());
    }

    private static boolean givesRoleManagement(Role role) {
        return AccessControlService.anyGives(List.of(role), Permission.MANAGE_ROLES);
    }

    /**
     * At least one active account of every school can always manage the roles, otherwise nobody could repair a
     * mistake in the default ones. Checked after the change, inside the transaction: a refusal cancels it.
     */
    private void assertSomeoneManagesRoles(boolean before, Role role) {
        if (before && !givesRoleManagement(role)
            && users.countOthersOfEverySchoolWith(Permission.MANAGE_ROLES.name(), NOBODY) == 0) {
            throw new BusinessException("Refused: no active account could manage the roles any more. "
                + "Give this permission to another role in use first");
        }
    }

    /** True when an account of these schools may hold the role: a shared role, or one of these schools. */
    static boolean usableIn(Role role, Collection<Ecole> schools) {
        return role.getEcole() == null
            || schools.stream().anyMatch(school -> school.getCode().equalsIgnoreCase(role.getEcole().getCode()));
    }

    /** A shared role, or a role of one of these schools: the others are never shown. */
    static boolean visible(Role role, Set<Long> schoolIds) {
        return role.getEcole() == null || schoolIds.contains(role.getEcole().getId());
    }

    private RoleResponse toResponse(Role role, Set<Long> schoolIds, boolean everySchool) {
        return new RoleResponse(role.getId(), role.getCode(), role.getLibelle(), role.getClient().name(),
            role.isActif(), role.getEcole() == null ? null : role.getEcole().getCode(),
            role.getTickedPermissions().stream().sorted().toList(),
            users.countByRoleInSchools(role.getCode(), schoolIds),
            everySchool || (role.getEcole() != null && !isOwn(role)));
    }
}
