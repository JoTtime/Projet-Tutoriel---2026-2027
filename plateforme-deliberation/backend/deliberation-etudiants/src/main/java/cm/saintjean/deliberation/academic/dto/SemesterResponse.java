package cm.saintjean.deliberation.academic.dto;

import java.time.LocalDate;

public record SemesterResponse(Long id, int rang, String libelle, LocalDate dateDebut, LocalDate dateFin) {
}
