package cm.saintjean.deliberation.academic.dto;

import cm.saintjean.deliberation.academic.entity.StatutAnnee;
import java.time.LocalDate;
import java.util.List;

/** An academic year as returned by the API, with its two semesters (rank 1, then rank 2). */
public record AcademicYearResponse(
    Long id,
    String libelle,
    LocalDate dateDebut,
    LocalDate dateFin,
    StatutAnnee statut,
    List<SemesterResponse> semestres) {
}
