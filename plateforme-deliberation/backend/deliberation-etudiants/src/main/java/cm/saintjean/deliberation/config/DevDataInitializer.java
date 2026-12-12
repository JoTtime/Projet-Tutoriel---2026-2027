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
 * DEV ONLY (profile "dev"): creates the single administrator of both schools (when it does not exist yet), so
 * you can sign in right after the migrations and create every other account from "Users and roles".
 * Password Demo@2026, to be changed at the first use.
 *
 * <pre>
 *   admin@demo.local   ADMIN, SJI + SJM   (login "admin" also works)
 * </pre>
 */
@Component
@Profile("dev")
public class DevDataInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevDataInitializer.class);
    static final String PASSWORD = "Demo@2026";

    private record DemoAccount(String login, String email, String prenom, String nom, String roleCode,
                               List<String> ecoles) {
    }

    /** The only demo account: the single administrator of both schools. Everyone else is created from the web app. */
    private static final List<DemoAccount> ACCOUNTS = List.of(
        new DemoAccount("admin", "admin@demo.local", "Démo", "Administrateur", "ADMIN", List.of("SJI", "SJM")));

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
            log.warn("DEV: {} demo account(s) created (admin@demo.local, password '{}'). Never use this in production.",
                created, PASSWORD);
        }
    }
}
