package cm.saintjean.deliberation.deliberation.repository;

import cm.saintjean.deliberation.deliberation.entity.Deliberation;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DeliberationRepository extends JpaRepository<Deliberation, Long> {

    boolean existsByAnneeAcademiqueIdAndClasseId(Long anneeAcademiqueId, Long classeId);

    @EntityGraph(attributePaths = {
        "ecole", "anneeAcademique", "cycle", "cycle.ecole", "filiere", "classe", "classe.specialite",
        "reglePassage", "creePar", "jury", "jury.utilisateur"
    })
    @Query("select distinct d from Deliberation d "
        + "where d.ecole.id in :schoolIds "
        + "  and (:anneeId is null or d.anneeAcademique.id = :anneeId) "
        + "order by d.creeLe desc, d.id desc")
    List<Deliberation> findBySchoolIdsAndYear(@Param("schoolIds") Collection<Long> schoolIds,
                                              @Param("anneeId") Long anneeId);

    @Override
    @EntityGraph(attributePaths = {
        "ecole", "anneeAcademique", "cycle", "cycle.ecole", "filiere", "classe", "classe.specialite",
        "reglePassage", "creePar", "jury", "jury.utilisateur"
    })
    Optional<Deliberation> findById(Long id);
}
