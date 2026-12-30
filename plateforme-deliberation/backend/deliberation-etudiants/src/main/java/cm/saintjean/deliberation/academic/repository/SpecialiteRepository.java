package cm.saintjean.deliberation.academic.repository;

import cm.saintjean.deliberation.academic.entity.Specialite;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SpecialiteRepository extends JpaRepository<Specialite, Long> {

    @EntityGraph(attributePaths = {"filiere", "filiere.ecole"})
    @Query("select s from Specialite s where s.filiere.ecole.id in :schoolIds "
        + "order by s.filiere.ecole.code, s.filiere.libelle, s.libelle")
    List<Specialite> findBySchoolIds(@Param("schoolIds") Collection<Long> schoolIds);

    @Override
    @EntityGraph(attributePaths = {"filiere", "filiere.ecole"})
    Optional<Specialite> findById(Long id);

    boolean existsByFiliereIdAndLibelleIgnoreCase(Long filiereId, String libelle);

    boolean existsByFiliereIdAndLibelleIgnoreCaseAndIdNot(Long filiereId, String libelle, Long id);
}
