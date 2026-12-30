package cm.saintjean.deliberation.academic.repository;

import cm.saintjean.deliberation.academic.entity.Filiere;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FiliereRepository extends JpaRepository<Filiere, Long> {

    @EntityGraph(attributePaths = {"ecole"})
    @Query("select f from Filiere f where f.ecole.id in :schoolIds order by f.ecole.code, f.libelle")
    List<Filiere> findBySchoolIds(@Param("schoolIds") Collection<Long> schoolIds);

    @Override
    @EntityGraph(attributePaths = {"ecole"})
    Optional<Filiere> findById(Long id);

    boolean existsByEcoleIdAndLibelleIgnoreCase(Long ecoleId, String libelle);

    boolean existsByEcoleIdAndLibelleIgnoreCaseAndIdNot(Long ecoleId, String libelle, Long id);
}
