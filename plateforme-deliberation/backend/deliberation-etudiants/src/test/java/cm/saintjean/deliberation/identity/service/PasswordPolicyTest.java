package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class PasswordPolicyTest {

    @Test
    void acceptsDemoPassword() {
        assertTrue(PasswordPolicy.violations("Demo@2026").isEmpty());
    }

    @Test
    void rejectsWeakPasswords() {
        assertFalse(PasswordPolicy.violations("short").isEmpty());
        assertFalse(PasswordPolicy.violations("alllowercase1").isEmpty());
        assertFalse(PasswordPolicy.violations("NoDigitsHere").isEmpty());
    }

    @Test
    void generatedPasswordsRespectThePolicy() {
        for (int i = 0; i < 50; i++) {
            assertTrue(PasswordPolicy.violations(PasswordPolicy.generateTemporary()).isEmpty());
        }
    }
}
