package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.academic.entity.Ecole;
import java.util.Collection;
import java.util.Locale;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * The institutional e-mail domain of each school, stored with the school (PB-64). An account that uses the address of a
 * school must belong to that school, otherwise the person would receive the data of another one. An address of no school
 * (external jury member, the administrator) is accepted anywhere.
 * A domain without a dot ("myschool") covers every ending (.org, .cm...); with a dot ("myschool.org") only that one.
 */
public final class SchoolEmailDomain {

    private SchoolEmailDomain() {
    }

    /** The active school whose domain this address uses, or empty. */
    public static Optional<Ecole> schoolOf(String email, Collection<Ecole> schools) {
        int at = email == null ? -1 : email.lastIndexOf('@');
        if (at < 0) {
            return Optional.empty();
        }
        String host = email.substring(at + 1).trim().toLowerCase(Locale.ROOT);
        return schools.stream()
            .filter(Ecole::isActif)
            .filter(school -> school.getDomaineEmail() != null && overlap(host, school.getDomaineEmail()))
            .findFirst();
    }

    /** True when the same address could belong to both domains. */
    public static boolean overlap(String first, String second) {
        String one = first.toLowerCase(Locale.ROOT);
        String two = second.toLowerCase(Locale.ROOT);
        return one.contains(".") && two.contains(".") ? one.equals(two) : firstLabel(one).equals(firstLabel(two));
    }

    /**
     * Problem to report when the address belongs to a school that is not among the account's assigned schools,
     * or empty when they agree. An account with several schools is allowed as long as the domain's school is included
     * (PB-04); an external address belonging to no school is accepted anywhere.
     */
    public static Optional<String> mismatch(String email, Collection<Ecole> own, Collection<Ecole> every) {
        if (own == null || own.isEmpty()) {
            return Optional.empty();
        }
        return schoolOf(email, every)
            .filter(school -> own.stream().noneMatch(assigned -> assigned.getCode().equalsIgnoreCase(school.getCode())))
            .map(school -> {
                String chosen = own.stream().map(Ecole::getCode).sorted().collect(Collectors.joining(", "));
                return "the e-mail '" + email + "' is an address of " + school.getCode() + " (@"
                    + school.getDomaineEmail() + "): " + (own.size() == 1
                    ? "choose the school " + school.getCode() + ", not " + chosen
                    : "include the school " + school.getCode() + " (assigned: " + chosen + ")");
            });
    }

    private static String firstLabel(String host) {
        int dot = host.indexOf('.');
        return dot < 0 ? host : host.substring(0, dot);
    }
}
