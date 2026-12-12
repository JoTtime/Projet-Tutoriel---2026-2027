package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.exception.BusinessException;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;

/** Password rules and temporary password generation. */
public final class PasswordPolicy {

    public static final int MIN_LENGTH = 8;

    private static final String UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final String LOWER = "abcdefghijkmnpqrstuvwxyz";
    private static final String DIGITS = "23456789";
    private static final String SPECIAL = "@#$%&*!?";
    private static final SecureRandom RANDOM = new SecureRandom();

    private PasswordPolicy() {
    }

    /** Rules broken by the password (empty list when it is acceptable). */
    public static List<String> violations(String password) {
        List<String> problems = new ArrayList<>();
        if (password == null || password.length() < MIN_LENGTH) {
            problems.add("at least " + MIN_LENGTH + " characters");
            if (password == null) {
                return problems;
            }
        }
        if (password.length() > 72) {
            problems.add("at most 72 characters");
        }
        if (password.chars().noneMatch(Character::isUpperCase)) {
            problems.add("one uppercase letter");
        }
        if (password.chars().noneMatch(Character::isLowerCase)) {
            problems.add("one lowercase letter");
        }
        if (password.chars().noneMatch(Character::isDigit)) {
            problems.add("one digit");
        }
        return problems;
    }

    public static void check(String password) {
        List<String> problems = violations(password);
        if (!problems.isEmpty()) {
            throw new BusinessException("Password too weak, it needs: " + String.join(", ", problems));
        }
    }

    /** 12 random characters containing an uppercase letter, a lowercase letter, a digit and a symbol. */
    public static String generateTemporary() {
        String all = UPPER + LOWER + DIGITS + SPECIAL;
        List<Character> chars = new ArrayList<>();
        chars.add(pick(UPPER));
        chars.add(pick(LOWER));
        chars.add(pick(DIGITS));
        chars.add(pick(SPECIAL));
        while (chars.size() < 12) {
            chars.add(pick(all));
        }
        for (int i = chars.size() - 1; i > 0; i--) {
            int j = RANDOM.nextInt(i + 1);
            Character swap = chars.get(i);
            chars.set(i, chars.get(j));
            chars.set(j, swap);
        }
        StringBuilder result = new StringBuilder();
        for (Character c : chars) {
            result.append(c);
        }
        return result.toString();
    }

    private static char pick(String alphabet) {
        return alphabet.charAt(RANDOM.nextInt(alphabet.length()));
    }
}
