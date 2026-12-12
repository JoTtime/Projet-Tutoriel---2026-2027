package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Set;
import org.junit.jupiter.api.Test;

/** Login derived from the e-mail (item 18): never rejected for its shape, always unique, e-mail in lower case. */
class UserLoginRulesTest {

    @Test
    void anOrdinaryAddressIsItsOwnLogin() {
        assertEquals("j.dupont@saintjean.cm", UserService.uniqueLoginFor("J.Dupont@SaintJean.cm", login -> false));
    }

    @Test
    void aPlusAddressGetsACleanedUpLoginInsteadOfBeingRejected() {
        String login = UserService.uniqueLoginFor("jean+jury@saintjean.cm", login2 -> false);
        assertEquals("jean.jury@saintjean.cm", login);
        assertTrue(UserService.LOGIN_PATTERN.matcher(login).matches());
    }

    @Test
    void aVeryLongAddressIsCutToTheLoginLimit() {
        String email = "a".repeat(80) + "@saintjean.cm";
        String login = UserService.uniqueLoginFor(email, l -> false);
        assertTrue(login.length() <= 60);
        assertTrue(UserService.LOGIN_PATTERN.matcher(login).matches());
    }

    @Test
    void anOldLoginEqualToTheAddressDoesNotBlockTheNewOwner() {
        Set<String> taken = Set.of("old.owner@saintjean.cm");
        String login = UserService.uniqueLoginFor("old.owner@saintjean.cm", taken::contains);
        assertEquals("old.owner@saintjean.cm.2", login);
    }

    @Test
    void numbersAreAddedUntilTheLoginIsFree() {
        Set<String> taken = Set.of("jean+a@x.cm", "jean.a@x.cm", "jean.a@x.cm.2");
        assertEquals("jean.a@x.cm.3", UserService.uniqueLoginFor("jean+a@x.cm", taken::contains));
    }

    @Test
    void emailsAreStoredInLowerCaseAndBlankMeansNone() {
        assertEquals("a.b@saintjean.cm", UserService.normalizeEmail("  A.B@SaintJean.CM "));
        assertNull(UserService.normalizeEmail("   "));
        assertNull(UserService.normalizeEmail(null));
    }
}
