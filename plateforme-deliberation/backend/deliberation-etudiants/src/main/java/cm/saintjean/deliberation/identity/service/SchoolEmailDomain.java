package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.academic.entity.Ecole;
import java.util.Collection;
import java.util.Locale;
import java.util.Optional;

/**
 * The institutional e-mail domains of the two schools: an address {@code @saintjeaningenieur.<any>} belongs to SJI,
 * an address {@code @saintjeanmanagement.<any>} belongs to SJM. The web and mobile clients colour their screens from the
 * same rule (red for SJM, blue for SJI), so the school of an account must agree with its e-mail domain, otherwise the
 * person would see the colours of one school and the data of the other.
 * Any other domain (external jury member, the administrator) is accepted for any school.
 */
public final class SchoolEmailDomain {

    public static final String SJI_DOMAIN = "saintjeaningenieur";
    public static final String SJM_DOMAIN = "saintjeanmanagement";

    private SchoolEmailDomain() {
    }

    /** SJI or SJM when the address uses a school domain (whatever its ending: .org, .cm...), empty otherwise. */
    public static Optional<String> schoolOf(String email) {
        if (email == null) {
            return Optional.empty();
        }
        int at = email.lastIndexOf('@');
        if (at < 0) {
            return Optional.empty();
        }
        String host = email.substring(at + 1).trim().toLowerCase(Locale.ROOT);
        String label = host.contains(".") ? host.substring(0, host.indexOf('.')) : host;
        if (SJI_DOMAIN.equals(label)) {
            return Optional.of("SJI");
        }
        if (SJM_DOMAIN.equals(label)) {
            return Optional.of("SJM");
        }
        return Optional.empty();
    }

    /**
     * Problem to report when the e-mail domain names a school the account does not belong to, or empty when they agree.
     * An account with several schools (the single administrator) is not checked.
     */
    public static Optional<String> mismatch(String email, Collection<Ecole> schools) {
        Optional<String> domainSchool = schoolOf(email);
        if (domainSchool.isEmpty() || schools == null || schools.size() != 1) {
            return Optional.empty();
        }
        String school = schools.iterator().next().getCode();
        if (domainSchool.get().equalsIgnoreCase(school)) {
            return Optional.empty();
        }
        return Optional.of("the e-mail '" + email + "' is an address of " + domainSchool.get()
            + " (@" + (domainSchool.get().equals("SJI") ? SJI_DOMAIN : SJM_DOMAIN) + "): choose the school "
            + domainSchool.get() + ", not " + school);
    }
}
