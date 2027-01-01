package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.exception.NotFoundException;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.security.CurrentUser;
import java.util.Collection;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Multi-tenancy of the administration (SFR-24, A3): an administrator only sees and changes the
 * accounts of the schools he or she is affiliated with. A person of another school is reported as
 * not found, so the existence of the account is not revealed.
 */
@Component
@Transactional(readOnly = true)
public class AdminScope {

    private final UtilisateurRepository users;
    private final EcoleRepository ecoles;

    public AdminScope(UtilisateurRepository users, EcoleRepository ecoles) {
        this.users = users;
        this.ecoles = ecoles;
    }

    /** Schools of the administrator who makes the current request. */
    public Set<Ecole> schools() {
        Long id = CurrentUser.require().getId();
        Utilisateur admin = users.findById(id).orElseThrow(() -> new NotFoundException("User not found"));
        return Set.copyOf(admin.getEcoles());
    }

    public Set<Long> schoolIds() {
        return schools().stream().map(Ecole::getId).collect(Collectors.toSet());
    }

    /** True for the administrator of the platform, whose account has every school. */
    public boolean managesEverySchool() {
        return schoolIds().size() == ecoles.count();
    }

    /** For what all the schools share: someone who manages one school must not change it for the others. */
    public void assertManagesEverySchool(String what) {
        if (!managesEverySchool()) {
            throw new BusinessException(what + " can only be changed by someone who manages every school");
        }
    }

    public boolean contains(Ecole school) {
        return schools().stream().anyMatch(own -> sameSchool(own, school));
    }

    /** 404 when the account has no school in common with the administrator. */
    public void assertCanManage(Utilisateur target) {
        Set<Ecole> own = schools();
        boolean shared = target.getEcoles().stream().anyMatch(school -> own.stream().anyMatch(o -> sameSchool(o, school)));
        if (!shared) {
            throw new NotFoundException("User " + target.getId() + " not found");
        }
    }

    /** The schools given for an account must all be schools of the administrator. */
    public void assertWithin(Collection<Ecole> requested) {
        Set<Ecole> own = schools();
        for (Ecole school : requested) {
            if (own.stream().noneMatch(o -> sameSchool(o, school))) {
                throw new BusinessException("School '" + school.getCode() + "' is outside your affiliations");
            }
        }
    }

    private static boolean sameSchool(Ecole a, Ecole b) {
        return a.getCode().equalsIgnoreCase(b.getCode());
    }
}
