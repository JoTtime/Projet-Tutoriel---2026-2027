package cm.saintjean.deliberation.academic.entity;

/**
 * Status of an academic year (UC-04). A year moves forward only: PLANIFIEE, OUVERTE, CLOTUREE, ARCHIVEE.
 * A past year may go from PLANIFIEE straight to CLOTUREE, to load earlier results. A closed year is never reopened.
 */
public enum StatutAnnee {
    PLANIFIEE,
    OUVERTE,
    CLOTUREE,
    ARCHIVEE;

    /** Only a planned or open year can still be edited. */
    public boolean isEditable() {
        return this == PLANIFIEE || this == OUVERTE;
    }
}
