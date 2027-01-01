package cm.saintjean.deliberation.academic.dto;

import cm.saintjean.deliberation.academic.entity.SchoolColor;

/** A school with its settings, logo and counts (PB-64). */
public record SchoolResponse(
    Long id,
    String code,
    String libelle,
    boolean actif,
    SchoolColor couleur,
    String domaineEmail,
    String email,
    String telephone,
    String adresse,
    String logo,
    /** Programmes (filières) configured in this school. */
    long filieres,
    /** Cohorts (classes) configured in this school. */
    long classes,
    /** Active accounts belonging only to this school (they lose access if it is deactivated). */
    long utilisateursExclusifs,
    /** True when the signed-in account manages every school and may edit this one. */
    boolean modifiable,
    /** Counts of configuration items copied at creation time; null when started empty or outside creation. */
    SchoolCopySummary copie) {
}
