package cm.saintjean.deliberation.identity.service;

import java.util.regex.Pattern;
import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.exception.ConflictException;
import cm.saintjean.deliberation.exception.NotFoundException;
import cm.saintjean.deliberation.identity.dto.CreateUserRequest;
import cm.saintjean.deliberation.identity.dto.PageResponse;
import cm.saintjean.deliberation.identity.dto.TemporaryPasswordResponse;
import cm.saintjean.deliberation.identity.dto.UpdateUserRequest;
import cm.saintjean.deliberation.identity.dto.UserCreatedResponse;
import cm.saintjean.deliberation.identity.dto.UserResponse;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.RoleRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.security.AccessControlService;
import cm.saintjean.deliberation.security.CurrentUser;
import cm.saintjean.deliberation.security.Permission;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** User management by the administrator (UC-03). */
@Service
public class UserService {

    private static final String ENTITY = "Utilisateur";

    /** Same rule as the CreateUserRequest and the file import: 3 to 60 characters. */
    static final Pattern LOGIN_PATTERN = Pattern.compile("^[a-z0-9._@-]{3,60}$");

    private final UtilisateurRepository users;
    private final RoleRepository roles;
    private final EcoleRepository ecoles;
    private final PasswordEncoder passwordEncoder;
    private final AuditService audit;
    private final UserMapper mapper;
    private final CredentialMailService mail;
    private final AdminScope scope;

    public UserService(UtilisateurRepository users, RoleRepository roles, EcoleRepository ecoles,
                       PasswordEncoder passwordEncoder,
                       AuditService audit, UserMapper mapper, CredentialMailService mail, AdminScope scope) {
        this.mail = mail;
        this.scope = scope;
        this.users = users;
        this.roles = roles;
        this.ecoles = ecoles;
        this.passwordEncoder = passwordEncoder;
        this.audit = audit;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public PageResponse<UserResponse> search(String text, String role, Boolean actif, Boolean jamais, String ecole,
                                             Pageable pageable) {
        Set<Long> schoolIds = scope.schoolIds();
        Specification<Utilisateur> filter = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            // multi-tenancy (SFR-24): only the accounts of the schools of the administrator
            query.distinct(true);
            Join<Utilisateur, Ecole> schoolJoin = root.join("ecoles");
            predicates.add(schoolJoin.get("id").in(schoolIds));
            if (ecole != null && !ecole.isBlank()) {
                predicates.add(cb.equal(cb.upper(schoolJoin.get("code")), ecole.trim().toUpperCase(Locale.ROOT)));
            }
            if (text != null && !text.isBlank()) {
                String pattern = "%" + text.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                    cb.like(cb.lower(root.get("login")), pattern),
                    cb.like(cb.lower(root.get("nom")), pattern),
                    cb.like(cb.lower(root.get("prenom")), pattern),
                    cb.like(cb.lower(root.get("email")), pattern)));
            }
            if (role != null && !role.isBlank()) {
                Join<Utilisateur, Role> roleJoin = root.join("roles");
                predicates.add(cb.equal(roleJoin.get("code"), role.trim().toUpperCase(Locale.ROOT)));
            }
            if (actif != null) {
                predicates.add(cb.equal(root.get("actif"), actif));
            }
            if (Boolean.TRUE.equals(jamais)) {
                // never signed in: the account has no last-connection date yet
                predicates.add(cb.isNull(root.get("derniereConnexion")));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        Page<UserResponse> page = users.findAll(filter, pageable).map(mapper::toResponse);
        return PageResponse.of(page);
    }

    @Transactional(readOnly = true)
    public UserResponse get(Long id) {
        return mapper.toResponse(findManaged(id));
    }

    @Transactional
    public UserCreatedResponse create(CreateUserRequest request) {
        String email = normalizeEmail(request.email());
        // an explicit login must be free; a login derived from the e-mail is made unique by itself
        String login = blankToNull(request.login()) != null
            ? deriveLogin(request.login(), email)
            : uniqueLoginFor(email, users::existsByLoginIgnoreCase);
        if (users.existsByLoginIgnoreCase(login)) {
            throw new ConflictException("The login '" + login + "' is already used");
        }
        if (email != null && users.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("The email '" + email + "' is already used");
        }
        Set<Ecole> schools = resolveEcoles(request.ecoles());
        scope.assertWithin(schools);
        assertSchoolsActive(schools, Set.of());
        Set<Role> newRoles = resolveRoles(request.roles());
        assertRolesAndSchoolsPresent(newRoles, schools);
        assertRolesUsable(newRoles, schools, Set.of());
        assertEmailMatchesSchool(email, schools, ecoles.findAll());

        // A3: random temporary password, stored only as a hash, sent by e-mail, never shown to the administrator.
        String temporaryPassword = PasswordPolicy.generateTemporary();

        Utilisateur user = new Utilisateur();
        user.setLogin(login);
        user.setNom(request.nom().trim());
        user.setPrenom(request.prenom().trim());
        user.setEmail(email);
        user.setActif(true);
        user.setMotDePasse(passwordEncoder.encode(temporaryPassword));
        user.setDoitChangerMdp(true);
        assertAdminRoleNotGranted(newRoles, null);
        user.setRoles(newRoles);
        user.setEcoles(schools);
        user = users.save(user);

        audit.log(ENTITY, user.getId(), "CREATE", null, mapper.snapshot(user), null);
        boolean emailSent = mail.sendWelcome(user, temporaryPassword);
        return new UserCreatedResponse(mapper.toResponse(user), emailSent);
    }

    @Transactional
    public UserResponse update(Long id, UpdateUserRequest request) {
        Utilisateur user = findManaged(id);
        Map<String, Object> before = mapper.snapshot(user);

        String email = normalizeEmail(request.email());
        if (email != null && users.existsByEmailIgnoreCaseAndIdNot(email, id)) {
            throw new ConflictException("The email '" + email + "' is already used");
        }
        Set<Role> newRoles = resolveRoles(request.roles());
        Set<Ecole> requestedSchools = resolveEcoles(request.ecoles());
        scope.assertWithin(requestedSchools);
        assertSchoolsActive(requestedSchools, user.getEcoles());
        assertRolesAndSchoolsPresent(newRoles, requestedSchools);
        assertRolesUsable(newRoles, requestedSchools, user.getRoles());
        List<Ecole> everySchool = ecoles.findAll();
        assertEmailMatchesSchool(email, requestedSchools, everySchool);
        assertAdminRoleNotGranted(newRoles, user);
        boolean losesEverySchool = !everySchool.isEmpty()
            && user.getEcoles().size() >= everySchool.size()
            && requestedSchools.size() < everySchool.size();
        boolean losesAdmin = isAdministrator(user.getRoles()) && !isAdministrator(newRoles);
        if (losesAdmin) {
            assertNotSelf(id, "You cannot remove your own administrator role");
            assertAnotherActiveAdmin(user);
        } else if (isAdministrator(user.getRoles()) && losesEverySchool) {
            assertAnotherActiveAdmin(user);
        }
        if (!AccessControlService.anyGives(newRoles, Permission.MANAGE_ROLES) || losesEverySchool) {
            assertAnotherRoleManager(user);
        }
        if (!AccessControlService.anyGives(newRoles, Permission.MANAGE_SCHOOLS) || losesEverySchool) {
            assertAnotherSchoolManager(user);
        }

        user.setNom(request.nom().trim());
        user.setPrenom(request.prenom().trim());
        // a login that was derived from the e-mail follows it, so an old address never stays reserved
        String oldEmail = user.getEmail();
        if (email != null && oldEmail != null && !email.equalsIgnoreCase(oldEmail)
            && user.getLogin().equalsIgnoreCase(oldEmail)) {
            user.setLogin(uniqueLoginFor(email, users::existsByLoginIgnoreCase));
        }
        user.setEmail(email);
        user.getRoles().clear();
        user.getRoles().addAll(newRoles);
        // replace the account's schools with the chosen assignment (PB-04)
        user.getEcoles().clear();
        user.getEcoles().addAll(requestedSchools);
        user = users.save(user);

        audit.log(ENTITY, id, "UPDATE", before, mapper.snapshot(user), null);
        return mapper.toResponse(user);
    }

    @Transactional
    public UserResponse setActive(Long id, boolean actif) {
        Utilisateur user = findManaged(id);
        if (user.isActif() == actif) {
            return mapper.toResponse(user);
        }
        Map<String, Object> before = mapper.snapshot(user);
        if (!actif) {
            assertNotSelf(id, "You cannot deactivate your own account");
            assertAnotherActiveAdmin(user);
            assertAnotherRoleManager(user);
            assertAnotherSchoolManager(user);
        } else {
            user.setTentativesEchouees(0);
            user.setVerrouilleJusqua(null);
        }
        user.setActif(actif);
        user = users.save(user);

        audit.log(ENTITY, id, actif ? "ACTIVATE" : "DEACTIVATE", before, mapper.snapshot(user), null);
        return mapper.toResponse(user);
    }

    /**
     * Gives the account a new random temporary password, sent by e-mail only (A3). Every session of
     * the user is closed (the token version is raised). Also the way to send the password again when
     * the first e-mail did not arrive.
     */
    @Transactional
    public TemporaryPasswordResponse resetPassword(Long id) {
        Utilisateur user = findManaged(id);
        String temporaryPassword = PasswordPolicy.generateTemporary();
        user.setMotDePasse(passwordEncoder.encode(temporaryPassword));
        user.setDoitChangerMdp(true);
        user.setTentativesEchouees(0);
        user.setVerrouilleJusqua(null);
        user.invalidateTokens();
        users.save(user);

        audit.log(ENTITY, id, "PASSWORD_RESET", null, null, "Password reset by an administrator");
        boolean emailSent = mail.sendReset(user, temporaryPassword);
        return new TemporaryPasswordResponse(user.getId(), user.getLogin(), emailSent);
    }

    /**
     * Permanent deletion. Only possible for an account that nothing refers to yet; once a user has
     * acted (audit trail, decisions...) the account must be deactivated instead, to keep traceability.
     */
    @Transactional
    public void delete(Long id) {
        Utilisateur user = findManaged(id);
        assertNotSelf(id, "You cannot delete your own account");
        assertAnotherActiveAdmin(user);
        assertAnotherRoleManager(user);
        assertAnotherSchoolManager(user);
        Map<String, Object> before = mapper.snapshot(user);
        try {
            users.delete(user);
            users.flush();
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException(
                "This user is referenced by other records (audit trail, decisions...). Deactivate the account instead");
        }
        audit.log(ENTITY, id, "DELETE", before, null, null);
    }

    // ------------------------------------------------------------------ helpers

    /** The account, only when it belongs to a school of the administrator (otherwise 404). */
    private Utilisateur findManaged(Long id) {
        Utilisateur user = users.findById(id).orElseThrow(() -> new NotFoundException("User " + id + " not found"));
        scope.assertCanManage(user);
        return user;
    }

    /** The administrator is whoever may manage the accounts: a permission of the role (Table 7), not its name. */
    static boolean isAdministrator(Collection<Role> roles) {
        return AccessControlService.anyGives(roles, Permission.MANAGE_USERS);
    }

    /**
     * An account must hold at least one role and belong to at least one school (PB-04).
     * Multiple roles (including web and mobile roles) and multiple schools are allowed.
     */
    static void assertRolesAndSchoolsPresent(Set<Role> roles, Set<Ecole> schools) {
        if (roles == null || roles.isEmpty()) {
            throw new BusinessException("At least one role is required");
        }
        if (schools == null || schools.isEmpty()) {
            throw new BusinessException("At least one school is required");
        }
    }

    /** A deactivated school accepts no new accounts; an account that already belongs to it may still be edited. */
    private static void assertSchoolsActive(Set<Ecole> requested, Set<Ecole> alreadyHeld) {
        for (Ecole school : requested) {
            boolean kept = alreadyHeld.stream().anyMatch(existing -> existing.getCode().equalsIgnoreCase(school.getCode()));
            if (!school.isActif() && !kept) {
                throw new BusinessException("The school '" + school.getCode() + "' is deactivated: choose an active school");
            }
        }
    }

    /** A deactivated role is no longer given (an account that has it keeps it); a school's role stays in that school. */
    private static void assertRolesUsable(Set<Role> newRoles, Set<Ecole> schools, Set<Role> alreadyHeld) {
        for (Role role : newRoles) {
            if (!role.isActif() && !alreadyHeld.contains(role)) {
                throw new BusinessException("The role '" + role.getLibelle() + "' is deactivated: choose another one");
            }
            if (!RoleService.usableIn(role, schools)) {
                throw new BusinessException("The role '" + role.getLibelle() + "' belongs to another school");
            }
        }
    }

    /** The school of an account must agree with its institutional e-mail domain (see SchoolEmailDomain). */
    static void assertEmailMatchesSchool(String email, Set<Ecole> schools, Collection<Ecole> every) {
        SchoolEmailDomain.mismatch(email, schools, every).ifPresent(problem -> {
            throw new BusinessException(Character.toUpperCase(problem.charAt(0)) + problem.substring(1));
        });
    }

    /**
     * There is one administrator account for every school: the Administrator role cannot be given to a new account
     * nor added to an existing one. An account that already has it keeps it.
     */
    private void assertAdminRoleNotGranted(Set<Role> newRoles, Utilisateur existing) {
        if (isAdministrator(newRoles) && (existing == null || !isAdministrator(existing.getRoles()))) {
            throw new BusinessException("The Administrator role cannot be given to another account: "
                + "there is a single administrator for every school");
        }
    }

    Set<Role> resolveRoles(Collection<String> codes) {
        Set<Role> resolved = new HashSet<>();
        for (String code : codes) {
            String normalized = code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
            Role role = roles.findByCode(normalized).orElseThrow(() -> new BusinessException(
                "Unknown role '" + code + "'. Allowed roles: " + allowedRoles()));
            resolved.add(role);
        }
        return resolved;
    }

    Set<Ecole> resolveEcoles(Collection<String> codes) {
        Set<Ecole> resolved = new HashSet<>();
        for (String code : codes) {
            String normalized = code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
            Ecole ecole = ecoles.findByCode(normalized).orElseThrow(() -> new BusinessException(
                "Unknown school '" + code + "'. Allowed schools: "
                    + String.join(", ", ecoles.findAll().stream().map(Ecole::getCode).sorted().toList())));
            resolved.add(ecole);
        }
        if (resolved.isEmpty()) {
            throw new BusinessException("At least one school is required");
        }
        return resolved;
    }

    /** An explicit login must respect the pattern; without one, see {@link #uniqueLoginFor}. */
    static String deriveLogin(String login, String email) {
        String value = blankToNull(login);
        if (value == null) {
            value = email;
        }
        if (value == null) {
            throw new BusinessException("Either a login or an e-mail address is required");
        }
        value = value.toLowerCase(Locale.ROOT);
        if (!LOGIN_PATTERN.matcher(value).matches()) {
            throw new BusinessException("'" + value + "' cannot be used as a login (3 to 60 characters: letters, "
                + "digits and . _ @ -). Provide a separate login");
        }
        return value;
    }

    /**
     * Login of an account created from an e-mail address (people sign in with the e-mail, the login is
     * only a unique handle). The address itself when it fits the login pattern and is free; otherwise a
     * cleaned-up form of it (a "+" or any other forbidden character becomes "." and the length is cut to 60)
     * followed by a number if needed.
     */
    static String uniqueLoginFor(String email, java.util.function.Predicate<String> taken) {
        if (email == null) {
            throw new BusinessException("Either a login or an e-mail address is required");
        }
        String lower = email.toLowerCase(Locale.ROOT);
        if (LOGIN_PATTERN.matcher(lower).matches() && !taken.test(lower)) {
            return lower;
        }
        String base = lower.replaceAll("[^a-z0-9._@-]+", ".").replaceAll("\\.{2,}", ".").replaceAll("^[.]+|[.]+$", "");
        if (base.length() > 56) {
            base = base.substring(0, 56);
        }
        while (base.length() < 3) {
            base = base + "x";
        }
        if (!taken.test(base)) {
            return base;
        }
        for (int n = 2; n < 10_000; n++) {
            String candidate = base + "." + n;
            if (!taken.test(candidate)) {
                return candidate;
            }
        }
        throw new BusinessException("Could not build a free login for '" + email + "'");
    }

    /** E-mail addresses are stored in lower case (the sign-in does not depend on the case typed). */
    static String normalizeEmail(String email) {
        String value = blankToNull(email);
        return value == null ? null : value.toLowerCase(Locale.ROOT);
    }

    private String allowedRoles() {
        Set<Long> schoolIds = scope.schoolIds();
        return String.join(", ", roles.findAll().stream()
            .filter(role -> role.isActif() && RoleService.visible(role, schoolIds))
            .map(Role::getCode).sorted().toList());
    }

    private void assertNotSelf(Long id, String message) {
        if (id.equals(CurrentUser.idOrNull())) {
            throw new BusinessException(message);
        }
    }

    /** The platform must always keep at least one active administrator. */
    private void assertAnotherActiveAdmin(Utilisateur user) {
        if (user.isActif() && isAdministrator(user.getRoles())
            && users.countOthersOfEverySchoolWith(Permission.MANAGE_USERS.name(), user.getId()) == 0) {
            throw new BusinessException("This is the last active administrator: create or keep another one first");
        }
    }

    /** At least one active account of every school can always manage the roles (PB-63), whatever its role. */
    private void assertAnotherRoleManager(Utilisateur user) {
        if (user.isActif() && AccessControlService.anyGives(user.getRoles(), Permission.MANAGE_ROLES)
            && users.countOthersOfEverySchoolWith(Permission.MANAGE_ROLES.name(), user.getId()) == 0) {
            throw new BusinessException("This is the last active account that can manage the roles: keep another one first");
        }
    }

    /** At least one active account of every school can always manage the schools (PB-64), whatever its role. */
    private void assertAnotherSchoolManager(Utilisateur user) {
        if (user.isActif() && AccessControlService.anyGives(user.getRoles(), Permission.MANAGE_SCHOOLS)
            && users.countOthersOfEverySchoolWith(Permission.MANAGE_SCHOOLS.name(), user.getId()) == 0) {
            throw new BusinessException("This is the last active account that can manage the schools: keep another one first");
        }
    }

    static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
