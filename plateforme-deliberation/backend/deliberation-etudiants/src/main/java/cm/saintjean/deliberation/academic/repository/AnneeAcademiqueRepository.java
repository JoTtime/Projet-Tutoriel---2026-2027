package cm.saintjean.deliberation.academic.repository;

import cm.saintjean.deliberation.academic.entity.AnneeAcademique;
import cm.saintjean.deliberation.academic.entity.StatutAnnee;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AnneeAcademiqueRepository extends JpaRepository<AnneeAcademique, Long> {

    /** All years, the most recent first, with their semesters. */
    @EntityGraph(attributePaths = "semestres")
    List<AnneeAcademique> findAllByOrderByDateDebutDesc();

    /** The open year, if any (at most one: unique index of V11). */
    @EntityGraph(attributePaths = "semestres")
    Optional<AnneeAcademique> findFirstByStatut(StatutAnnee statut);

    boolean existsByLibelle(String libelle);

    boolean existsByLibelleAndIdNot(String libelle, Long id);
}
