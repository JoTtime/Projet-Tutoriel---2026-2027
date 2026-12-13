package cm.saintjean.deliberation.config;

import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.RoleRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * DEV ONLY (profile "dev"): creates demo accounts (each one only when its login and its e-mail do not exist yet),
 * so every role can be tested on the web and on the mobile app right after the migrations.
 * Existing accounts are never modified. Password of every account: Demo@2026.
 *
 * <pre>
 *   login              role           school  client
 *   admin              ADMIN          SJI+SJM web    (the single administrator of both schools)
 *   gestionnaire.sji   GESTIONNAIRE   SJI     web
 *   auditeur.sji       AUDITEUR       SJI     web
 *   president.sji      PRESIDENT      SJI     mobile
 *   jury.sji           JURY           SJI     mobile
 *   gestionnaire.sjm   GESTIONNAIRE   SJM     web
 *   auditeur.sjm       AUDITEUR       SJM     web
 *   president.sjm      PRESIDENT      SJM     mobile
 *   jury.sjm           JURY           SJM     mobile
 * </pre>
 * E-mail of each account: {@code <login>@saintjeaningenieur.org} for SJI, {@code <login>@saintjeanmanagement.org} for SJM
 * (admin: admin@demo.local). The clients take the school colours from that domain (red for SJM, blue for SJI).
 * The login or the e-mail can be used to sign in.
 */
@Component
@Profile("dev")
public class DevDataInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevDataInitializer.class);
    static final String PASSWORD = "Demo@2026";

    private record DemoAccount(String login, String email, String prenom, String nom, String roleCode,
                               List<String> ecoles) {
    }

    /**
     * The single administrator of both schools, then one account per other role and per school
     * (an ordinary account has exactly one role and one school, see UserService.assertOneRoleOneSchool).
     */
    private static final List<DemoAccount> ACCOUNTS = List.of(
        new DemoAccount("admin", "admin@demo.local", "Démo", "Administrateur", "ADMIN", List.of("SJI", "SJM")),
        new DemoAccount("gestionnaire.sji", "gestionnaire.sji@saintjeaningenieur.org", "Gaëlle", "Gestionnaire SJI", "GESTIONNAIRE", List.of("SJI")),
        new DemoAccount("auditeur.sji", "auditeur.sji@saintjeaningenieur.org", "Alain", "Auditeur SJI", "AUDITEUR", List.of("SJI")),
        new DemoAccount("president.sji", "president.sji@saintjeaningenieur.org", "Paul", "Président SJI", "PRESIDENT", List.of("SJI")),
        new DemoAccount("jury.sji", "jury.sji@saintjeaningenieur.org", "Judith", "Jury SJI", "JURY", List.of("SJI")),
        new DemoAccount("gestionnaire.sjm", "gestionnaire.sjm@saintjeanmanagement.org", "Gérard", "Gestionnaire SJM", "GESTIONNAIRE", List.of("SJM")),
        new DemoAccount("auditeur.sjm", "auditeur.sjm@saintjeanmanagement.org", "Aïcha", "Auditrice SJM", "AUDITEUR", List.of("SJM")),
        new DemoAccount("president.sjm", "president.sjm@saintjeanmanagement.org", "Pierre", "Président SJM", "PRESIDENT", List.of("SJM")),
        new DemoAccount("jury.sjm", "jury.sjm@saintjeanmanagement.org", "Joëlle", "Jury SJM", "JURY", List.of("SJM")));

    private final UtilisateurRepository users;
    private final RoleRepository roles;
    private final EcoleRepository ecoles;
    private final PasswordEncoder passwordEncoder;

    public DevDataInitializer(UtilisateurRepository users, RoleRepository roles, EcoleRepository ecoles,
                              PasswordEncoder passwordEncoder) {
        this.users = users;
        this.roles = roles;
        this.ecoles = ecoles;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(ApplicationArguments args) {
        int created = 0;
        for (DemoAccount account : ACCOUNTS) {
            if (users.existsByLoginIgnoreCase(account.login()) || users.existsByEmailIgnoreCase(account.email())) {
                continue;
            }
            Role role = roles.findByCode(account.roleCode()).orElse(null);
            if (role == null) {
                log.warn("Role {} not found (migration V2 not applied?): demo account '{}' not created",
                    account.roleCode(), account.login());
                continue;
            }
            Set<Role> accountRoles = new HashSet<>();
            accountRoles.add(role);

            Utilisateur user = new Utilisateur();
            user.setLogin(account.login());
            user.setNom(account.nom());
            user.setPrenom(account.prenom());
            user.setEmail(account.email());
            user.setActif(true);
            user.setMotDePasse(passwordEncoder.encode(PASSWORD));
            user.setRoles(accountRoles);
            Set<Ecole> accountEcoles = new HashSet<>();
            for (String code : account.ecoles()) {
                ecoles.findByCode(code).ifPresent(accountEcoles::add);
            }
            user.setEcoles(accountEcoles);
            users.save(user);
            created++;
        }
        if (created > 0) {
            log.warn("DEV: {} demo account(s) created (admin, gestionnaire.sji, jury.sjm..., password '{}'). "
                + "Never use this in production.", created, PASSWORD);
        }
    }
}
