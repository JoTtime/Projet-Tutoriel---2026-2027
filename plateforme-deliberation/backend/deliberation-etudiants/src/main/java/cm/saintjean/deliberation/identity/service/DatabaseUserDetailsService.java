package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.security.UserPrincipal;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

/** Loads a user (with roles) from the database by login. Used by the JWT filter on every request. */
@Service
public class DatabaseUserDetailsService implements UserDetailsService {

    private final UtilisateurRepository users;

    public DatabaseUserDetailsService(UtilisateurRepository users) {
        this.users = users;
    }

    @Override
    public UserPrincipal loadUserByUsername(String login) throws UsernameNotFoundException {
        return users.findByLoginIgnoreCase(login)
            .map(UserPrincipal::from)
            .orElseThrow(() -> new UsernameNotFoundException("Unknown user: " + login));
    }
}
