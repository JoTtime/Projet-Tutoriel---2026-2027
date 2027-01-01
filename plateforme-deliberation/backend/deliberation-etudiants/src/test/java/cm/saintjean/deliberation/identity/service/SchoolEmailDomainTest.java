package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.exception.BusinessException;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** The domain of each school is data (PB-64): the rule works for schools the code has never heard of. */
class SchoolEmailDomainTest {

    private final Ecole law = school("LAW", "lawschool");
    private final Ecole med = school("MED", "medicine.edu.cm");
    private final Ecole arts = school("ARTS", null);
    private final List<Ecole> every = List.of(law, med, arts);

    private static Ecole school(String code, String domain) {
        Ecole school = new Ecole(code, "School " + code);
        school.setDomaineEmail(domain);
        return school;
    }

    private Optional<String> schoolOf(String email) {
        return SchoolEmailDomain.schoolOf(email, every).map(Ecole::getCode);
    }

    @Test
    void aDomainWithoutADotCoversEveryEndingAndCase() {
        assertEquals(Optional.of("LAW"), schoolOf("a.b@lawschool.org"));
        assertEquals(Optional.of("LAW"), schoolOf("A.B@LawSchool.CM"));
    }

    @Test
    void aDomainWithADotIsTakenAsItIs() {
        assertEquals(Optional.of("MED"), schoolOf("c.d@medicine.edu.cm"));
        assertEquals(Optional.empty(), schoolOf("c.d@medicine.org"));
    }

    @Test
    void anyOtherAddressBelongsToNoSchool() {
        for (String email : List.of("admin@demo.local", "jury@gmail.com", "x@mail.lawschool.org", "no-at-sign")) {
            assertEquals(Optional.empty(), schoolOf(email), email);
        }
        assertEquals(Optional.empty(), schoolOf(null));
    }

    @Test
    void aDeactivatedSchoolNoLongerKeepsItsAddresses() {
        law.setActif(false);
        assertEquals(Optional.empty(), schoolOf("a.b@lawschool.org"));
    }

    @Test
    void twoDomainsOverlapWhenOneAddressCouldBelongToBoth() {
        assertTrue(SchoolEmailDomain.overlap("lawschool", "lawschool.org"));
        assertTrue(SchoolEmailDomain.overlap("lawschool.org", "LawSchool.org"));
        assertFalse(SchoolEmailDomain.overlap("lawschool.cm", "lawschool.org"));
        assertFalse(SchoolEmailDomain.overlap("lawschool", "medicine.edu.cm"));
    }

    @Test
    void theAddressOfAnotherSchoolIsRefused() {
        assertTrue(SchoolEmailDomain.mismatch("a@lawschool.org", Set.of(law), every).isEmpty());
        assertTrue(SchoolEmailDomain.mismatch("external@gmail.com", Set.of(arts), every).isEmpty());
        String problem = SchoolEmailDomain.mismatch("a@lawschool.org", Set.of(arts), every).orElseThrow();
        assertEquals("the e-mail 'a@lawschool.org' is an address of LAW (@lawschool): choose the school LAW, not ARTS", problem);
        BusinessException refusal = assertThrows(BusinessException.class,
            () -> UserService.assertEmailMatchesSchool("a@medicine.edu.cm", Set.of(law), every));
        assertTrue(refusal.getMessage().contains("choose the school MED"), refusal.getMessage());
    }

    @Test
    void multiSchoolAccountsMustIncludeTheMatchingDomainSchool() {
        // Multi-school account that includes the matching domain school is accepted (PB-04)
        assertTrue(SchoolEmailDomain.mismatch("a@lawschool.org", Set.of(law, med), every).isEmpty());
        // External / non-school e-mail is accepted for any multi-school assignment
        assertTrue(SchoolEmailDomain.mismatch("admin@demo.local", Set.of(med, arts), every).isEmpty());
        assertTrue(SchoolEmailDomain.mismatch("jury@gmail.com", Set.of(law, arts), every).isEmpty());
        // Multi-school account that excludes the matching domain school is refused
        String problem = SchoolEmailDomain.mismatch("a@lawschool.org", Set.of(med, arts), every).orElseThrow();
        assertEquals("the e-mail 'a@lawschool.org' is an address of LAW (@lawschool): include the school LAW (assigned: ARTS, MED)", problem);
    }
}
