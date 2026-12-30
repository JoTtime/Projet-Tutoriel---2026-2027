package cm.saintjean.deliberation.deliberation.entity;

/**
 * Lifecycle of a deliberation session (Product Backlog v5, README §7):
 * OUVERTE -> PRE_DELIBEREE -> EN_RATTRAPAGE -> CLOTUREE -> ROUVERTE -> ARCHIVEE.
 */
public enum StatutDeliberation {
    OUVERTE,
    PRE_DELIBEREE,
    EN_RATTRAPAGE,
    CLOTUREE,
    ROUVERTE,
    ARCHIVEE;

    public boolean allowsJuryChange() {
        return this == OUVERTE;
    }
}
