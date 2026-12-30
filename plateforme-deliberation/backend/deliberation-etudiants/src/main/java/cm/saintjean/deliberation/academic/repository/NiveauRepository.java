package cm.saintjean.deliberation.academic.repository;

import cm.saintjean.deliberation.academic.entity.Niveau;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NiveauRepository extends JpaRepository<Niveau, Long> {

    @EntityGraph(attributePaths = {"ecole"})
    @Query("select n from Niveau n where n.ecole.id in :schoolIds order by n.ecole.code, n.numero")
    List<Niveau> findBySchoolIds(@Param("schoolIds") Collection<Long> schoolIds);

    @Override
    @EntityGraph(attributePaths = {"ecole"})
    Optional<Niveau> findById(Long id);

    boolean existsByEcoleIdAndNumero(Long ecoleId, short numero);

    boolean existsByEcoleIdAndNumeroAndIdNot(Long ecoleId, short numero, Long id);

    boolean existsByEcoleIdAndLibelleIgnoreCase(Long ecoleId, String libelle);

    boolean existsByEcoleIdAndLibelleIgnoreCaseAndIdNot(Long ecoleId, String libelle, Long id);
}
