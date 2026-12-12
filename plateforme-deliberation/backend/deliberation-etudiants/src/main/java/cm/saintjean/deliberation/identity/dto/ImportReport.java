package cm.saintjean.deliberation.identity.dto;

import java.util.List;

/**
 * Report of a user import (or of its dry run). Valid rows are imported, invalid rows are
 * listed in errors and nothing is imported at all when dryRun is true.
 */
public record ImportReport(
    boolean dryRun,
    String fileName,
    int totalRows,
    int validRows,
    int createdCount,
    int rejectedCount,
    List<ImportedUser> created,
    List<RowError> errors) {

    /**
     * A created account (or, in a dry run, an account that WOULD be created).
     * The temporary password is only e-mailed to the user (emailSent), never returned (A3).
     */
    public record ImportedUser(int row, String login, String nom, String prenom, String email,
                               List<String> roles, List<String> ecoles, boolean emailSent) {
    }

    /** All problems found on one row of the file. */
    public record RowError(int row, String login, List<String> messages) {
    }
}
