package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.identity.dto.ImportReport;
import cm.saintjean.deliberation.identity.dto.ImportReport.ImportedUser;
import cm.saintjean.deliberation.identity.dto.ImportReport.RowError;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.RoleRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.identity.service.UserFileReader.FileRow;
import cm.saintjean.deliberation.identity.service.UserFileReader.ParsedFile;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/**
 * Import of existing users from a CSV or Excel file. Every row is checked (e-mail required, roles, schools among those of the administrator); valid rows are created
 * (all in one transaction), invalid rows are reported with the reason. With dryRun = true nothing
 * is saved, so the administrator can fix the file first.
 */
@Service
public class UserImportService {

    private static final Pattern LOGIN = Pattern.compile("^[a-z0-9._@-]{3,60}$");
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final Pattern ROLE_SEPARATOR = Pattern.compile("[;|,/]");
    /** Invented people of the example file. */
    private static final List<String> TEMPLATE_PEOPLE = List.of("Joseph;Abena;j.abena@example.org",
        "Esther;Mvondo;e.mvondo@example.org", "Brice;Nanga;b.nanga@example.org");

    private final UtilisateurRepository users;
    private final RoleRepository roles;
    private final EcoleRepository ecoles;
    private final PasswordEncoder passwordEncoder;
    private final AuditService audit;
    private final UserMapper mapper;
    private final CredentialMailService mail;
    private final AdminScope scope;

    public UserImportService(UtilisateurRepository users, RoleRepository roles, EcoleRepository ecoles,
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

    @Transactional
    public ImportReport importUsers(MultipartFile file, boolean dryRun) {
        ParsedFile parsed = UserFileReader.read(file);
        List<Ecole> everySchool = ecoles.findAll();
        Map<String, Ecole> ecoleLookup = buildEcoleLookup(everySchool);
        Set<Ecole> adminSchools = scope.schools();
        Map<String, List<Role>> roleLookup = buildRoleLookup(adminSchools);

        Map<String, Integer> loginsInFile = new HashMap<>();
        Map<String, Integer> emailsInFile = new HashMap<>();
        List<ImportedUser> created = new ArrayList<>();
        List<RowError> errors = new ArrayList<>();
        int validRows = 0;

        for (FileRow row : parsed.rows()) {
            Map<String, String> values = row.values();
            List<String> problems = new ArrayList<>();

            String login = values.getOrDefault("login", "").toLowerCase(Locale.ROOT);
            String nom = values.getOrDefault("nom", "");
            String prenom = values.getOrDefault("prenom", "");
            // E-mail addresses are stored in lower case.
            String email = values.getOrDefault("email", "").toLowerCase(Locale.ROOT);

            // The e-mail is required: the temporary password is sent to it (A3). Without a separate login, a free
            // login is built from it (an address with "+" or longer than 60 characters is cleaned up, not rejected).
            if (email.isEmpty()) {
                problems.add("email is required");
            } else if (login.isEmpty()) {
                final Map<String, Integer> usedInFile = loginsInFile;
                login = UserService.uniqueLoginFor(email,
                    candidate -> usedInFile.containsKey(candidate) || users.existsByLoginIgnoreCase(candidate));
            }
            if (!login.isEmpty()) {
                checkLogin(login, row.number(), loginsInFile, problems);
            }
            if (nom.isEmpty()) {
                problems.add("nom is required");
            } else if (nom.length() > 100) {
                problems.add("nom is too long (100 maximum)");
            }
            if (prenom.isEmpty()) {
                problems.add("prenom is required");
            } else if (prenom.length() > 100) {
                problems.add("prenom is too long (100 maximum)");
            }
            checkEmail(email, row.number(), emailsInFile, problems);
            List<String> schoolProblems = new ArrayList<>();
            Set<Ecole> userEcoles = resolveEcoles(values.getOrDefault("ecoles", ""), ecoleLookup, adminSchools, schoolProblems);
            Set<Role> userRoles = resolveRoles(values.getOrDefault("roles", ""), roleLookup, userEcoles, problems);
            problems.addAll(schoolProblems);
            SchoolEmailDomain.mismatch(email, userEcoles, everySchool).ifPresent(problems::add);

            if (!problems.isEmpty()) {
                errors.add(new RowError(row.number(), login, problems));
                continue;
            }
            validRows++;
            if (!dryRun) {
                // A3: random temporary password, only e-mailed, stored as a hash, never shown to the administrator.
                String temporaryPassword = PasswordPolicy.generateTemporary();
                Utilisateur user = new Utilisateur();
                user.setLogin(login);
                user.setNom(nom);
                user.setPrenom(prenom);
                user.setEmail(email.isEmpty() ? null : email);
                user.setActif(true);
                user.setMotDePasse(passwordEncoder.encode(temporaryPassword));
                user.setDoitChangerMdp(true);
                user.setRoles(userRoles);
                user.setEcoles(userEcoles);
                user = users.save(user);
                audit.log("Utilisateur", user.getId(), "CREATE", null, mapper.snapshot(user),
                    "Imported from file " + file.getOriginalFilename());
                created.add(new ImportedUser(row.number(), login, nom, prenom, user.getEmail(),
                    user.roleCodes(), user.ecoleCodes(), mail.sendWelcome(user, temporaryPassword)));
            } else {
                created.add(new ImportedUser(row.number(), login, nom, prenom, email.isEmpty() ? null : email,
                    userRoles.stream().map(Role::getCode).sorted().toList(),
                    userEcoles.stream().map(Ecole::getCode).sorted().toList(), false));
            }
        }

        if (!dryRun) {
            Map<String, Object> summary = new LinkedHashMap<>();
            summary.put("file", file.getOriginalFilename());
            summary.put("created", created.size());
            summary.put("rejected", errors.size());
            audit.log("Utilisateur", null, "IMPORT", null, summary, null);
        }
        return new ImportReport(dryRun, file.getOriginalFilename(), parsed.rows().size(), validRows,
            dryRun ? 0 : created.size(), errors.size(), created, errors);
    }

    /** Example file: roles and schools come from the database, so every row of it can really be imported. */
    @Transactional(readOnly = true)
    public String template() {
        List<Role> importable = roles.findAll().stream()
            .filter(role -> role.isActif() && role.getEcole() == null && !UserService.isAdministrator(Set.of(role)))
            .sorted(WorkspaceResolver.BY_PRIORITY)
            .toList();
        List<String> schools = scope.schools().stream().filter(Ecole::isActif).map(Ecole::getCode).sorted().toList();
        StringBuilder csv = new StringBuilder("First name;Last name;E-mail;Roles;Schools\n");
        for (int i = 0; i < Math.min(TEMPLATE_PEOPLE.size(), importable.size()) && !schools.isEmpty(); i++) {
            csv.append(TEMPLATE_PEOPLE.get(i)).append(';').append(importable.get(i).getCode())
                .append(';').append(schools.get(i % schools.size())).append('\n');
        }
        return csv.toString();
    }

    // ------------------------------------------------------------------ checks

    private void checkLogin(String login, int rowNumber, Map<String, Integer> seen, List<String> problems) {
        if (login.isEmpty()) {
            problems.add("login is required");
            return;
        }
        if (!LOGIN.matcher(login).matches()) {
            problems.add("login must contain 3 to 60 characters: letters, digits and . _ @ -");
        }
        Integer firstRow = seen.putIfAbsent(login, rowNumber);
        if (firstRow != null) {
            problems.add("login '" + login + "' is already used on row " + firstRow + " of the file");
        } else if (users.existsByLoginIgnoreCase(login)) {
            problems.add("login '" + login + "' already exists");
        }
    }

    private void checkEmail(String email, int rowNumber, Map<String, Integer> seen, List<String> problems) {
        if (email.isEmpty()) {
            return;
        }
        if (email.length() > 150 || !EMAIL.matcher(email).matches()) {
            problems.add("email '" + email + "' is not valid");
            return;
        }
        Integer firstRow = seen.putIfAbsent(email.toLowerCase(Locale.ROOT), rowNumber);
        if (firstRow != null) {
            problems.add("email '" + email + "' is already used on row " + firstRow + " of the file");
        } else if (users.existsByEmailIgnoreCase(email)) {
            problems.add("email '" + email + "' already exists");
        }
    }

    private Set<Role> resolveRoles(String cell, Map<String, List<Role>> lookup, Set<Ecole> schools, List<String> problems) {
        Set<Role> resolved = new LinkedHashSet<>();
        Set<String> unknown = new LinkedHashSet<>();
        boolean adminRefused = false;
        for (String part : ROLE_SEPARATOR.split(cell)) {
            if (part.isBlank()) {
                continue;
            }
            // several schools can each have a role with this name: the one of the person's school is meant
            List<Role> named = lookup.getOrDefault(UserFileReader.normalize(part), List.of());
            Role role = named.stream().filter(found -> schools.isEmpty() || RoleService.usableIn(found, schools))
                .findFirst().orElse(null);
            if (role == null) {
                unknown.add(part.trim());
            } else if (UserService.isAdministrator(Set.of(role))) {
                adminRefused = true;
            } else {
                resolved.add(role);
            }
        }
        if (adminRefused) {
            problems.add("the Administrator role cannot be given to another account: there is a single administrator for every school");
        }
        if (resolved.isEmpty() && unknown.isEmpty() && !adminRefused) {
            problems.add("a role is required");
        }
        if (resolved.size() > 1) {
            problems.add("a user has exactly one role: choose one of "
                + String.join(", ", resolved.stream().map(Role::getCode).sorted().toList()));
        }
        for (String name : unknown) {
            problems.add("unknown role '" + name + "' (allowed: " + String.join(", ", allowedCodes(lookup)) + ")");
        }
        return resolved;
    }

    private Set<Ecole> resolveEcoles(String cell, Map<String, Ecole> lookup, Set<Ecole> adminSchools,
                                     List<String> problems) {
        Set<Ecole> resolved = new LinkedHashSet<>();
        Set<String> unknown = new LinkedHashSet<>();
        for (String part : ROLE_SEPARATOR.split(cell)) {
            if (part.isBlank()) {
                continue;
            }
            Ecole ecole = lookup.get(UserFileReader.normalize(part));
            if (ecole == null) {
                unknown.add(part.trim());
            } else {
                resolved.add(ecole);
            }
        }
        if (resolved.isEmpty() && unknown.isEmpty()) {
            problems.add("a school is required (" + codes(adminSchools) + ")");
        }
        if (resolved.size() > 1) {
            problems.add("a user belongs to exactly one school: choose one of " + codes(resolved));
        }
        // an administrator only creates accounts in active schools he or she is affiliated with (A3, PB-64)
        for (Ecole school : resolved) {
            if (adminSchools.stream().noneMatch(own -> own.getCode().equalsIgnoreCase(school.getCode()))) {
                problems.add("school '" + school.getCode() + "' is outside your affiliations");
            } else if (!school.isActif()) {
                problems.add("school '" + school.getCode() + "' is deactivated");
            }
        }
        for (String name : unknown) {
            problems.add("unknown school '" + name + "' (allowed: " + codes(adminSchools) + ")");
        }
        return resolved;
    }

    private static String codes(Collection<Ecole> schools) {
        return String.join(", ", schools.stream().map(Ecole::getCode).distinct().sorted().toList());
    }

    /** Schools can be written as a code or a label, in any case. */
    private static Map<String, Ecole> buildEcoleLookup(List<Ecole> everySchool) {
        Map<String, Ecole> lookup = new HashMap<>();
        for (Ecole ecole : everySchool) {
            lookup.put(UserFileReader.normalize(ecole.getCode()), ecole);
            lookup.put(UserFileReader.normalize(ecole.getLibelle()), ecole);
        }
        return lookup;
    }

    /** The active roles of these schools, by code and by label, in any case, with or without accents. */
    private Map<String, List<Role>> buildRoleLookup(Set<Ecole> schools) {
        Map<String, List<Role>> lookup = new HashMap<>();
        for (Role role : roles.findAll()) {
            if (role.isActif() && RoleService.usableIn(role, schools)) {
                for (String name : Set.of(UserFileReader.normalize(role.getCode()), UserFileReader.normalize(role.getLibelle()))) {
                    lookup.computeIfAbsent(name, key -> new ArrayList<>()).add(role);
                }
            }
        }
        return lookup;
    }

    private static List<String> allowedCodes(Map<String, List<Role>> lookup) {
        Set<String> codes = new HashSet<>();
        lookup.values().forEach(named -> named.forEach(role -> codes.add(role.getCode())));
        return codes.stream().sorted().toList();
    }
}
