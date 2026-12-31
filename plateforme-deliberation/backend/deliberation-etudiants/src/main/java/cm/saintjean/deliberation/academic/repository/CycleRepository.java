package cm.saintjean.deliberation.academic.repository;

import cm.saintjean.deliberation.academic.entity.Cycle;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CycleRepository extends JpaRepository<Cycle, Long> {

    @EntityGraph(attributePaths = {"ecole"})
    @Query("select c from Cycle c where c.ecole.id in :schoolIds order by c.ecole.code, c.code")
    List<Cycle> findBySchoolIds(@Param("schoolIds") Collection<Long> schoolIds);

    boolean existsByEcoleIdAndCodeIgnoreCase(Long ecoleId, String code);

    boolean existsByEcoleIdAndCodeIgnoreCaseAndIdNot(Long ecoleId, String code, Long id);

    boolean existsByEcoleIdAndLibelleIgnoreCase(Long ecoleId, String libelle);

    boolean existsByEcoleIdAndLibelleIgnoreCaseAndIdNot(Long ecoleId, String libelle, Long id);
}
