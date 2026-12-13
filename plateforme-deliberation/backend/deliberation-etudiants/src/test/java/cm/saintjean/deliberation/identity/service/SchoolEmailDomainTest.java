package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.exception.BusinessException;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** The e-mail domain of a school decides the colours of the clients, so it must agree with the school of the account. */
class SchoolEmailDomainTest {

    private static Ecole school(String code) {
        Ecole ecole = mock(Ecole.class);
        when(ecole.getCode()).thenReturn(code);
        return ecole;
    }

    @Test
    void schoolDomainsAreRecognisedWhateverTheEndingAndCase() {
        assertEquals(Optional.of("SJI"), SchoolEmailDomain.schoolOf("a.b@saintjeaningenieur.org"));
        assertEquals(Optional.of("SJI"), SchoolEmailDomain.schoolOf("A.B@SaintJeanIngenieur.CM"));
        assertEquals(Optional.of("SJM"), SchoolEmailDomain.schoolOf("c.d@saintjeanmanagement.org"));
    }

    @Test
    void otherDomainsBelongToNoSchool() {
        assertEquals(Optional.empty(), SchoolEmailDomain.schoolOf("admin@demo.local"));
        assertEquals(Optional.empty(), SchoolEmailDomain.schoolOf("jury@gmail.com"));
        assertEquals(Optional.empty(), SchoolEmailDomain.schoolOf("x@mail.saintjeanmanagement.org"));
        assertEquals(Optional.empty(), SchoolEmailDomain.schoolOf("no-at-sign"));
        assertEquals(Optional.empty(), SchoolEmailDomain.schoolOf(null));
    }

    @Test
    void matchingDomainAndSchoolIsAccepted() {
        assertTrue(SchoolEmailDomain.mismatch("a@saintjeaningenieur.org", Set.of(school("SJI"))).isEmpty());
        assertTrue(SchoolEmailDomain.mismatch("a@saintjeanmanagement.org", Set.of(school("SJM"))).isEmpty());
    }

    @Test
    void otherDomainIsAcceptedForAnySchool() {
        assertTrue(SchoolEmailDomain.mismatch("external@gmail.com", Set.of(school("SJM"))).isEmpty());
    }

    @Test
    void domainOfTheOtherSchoolIsRefused() {
        String problem = SchoolEmailDomain.mismatch("a@saintjeanmanagement.org", Set.of(school("SJI"))).orElseThrow();
        assertTrue(problem.contains("SJM"), problem);
        BusinessException ex = assertThrows(BusinessException.class,
            () -> UserService.assertEmailMatchesSchool("a@saintjeaningenieur.org", Set.of(school("SJM"))));
        assertTrue(ex.getMessage().contains("choose the school SJI"), ex.getMessage());
    }

    @Test
    void theAdministratorWithBothSchoolsIsNotChecked() {
        assertTrue(SchoolEmailDomain.mismatch("a@saintjeanmanagement.org", Set.of(school("SJI"), school("SJM"))).isEmpty());
    }
}
