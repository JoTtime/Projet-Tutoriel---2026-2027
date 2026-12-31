package cm.saintjean.deliberation.academic.repository;

import cm.saintjean.deliberation.academic.entity.SemestreCursus;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SemestreCursusRepository extends JpaRepository<SemestreCursus, Long> {

    @EntityGraph(attributePaths = {"niveau", "niveau.ecole"})
    @Query("select s from SemestreCursus s where s.niveau.ecole.id in :schoolIds "
        + "order by s.niveau.ecole.code, s.niveau.numero, s.rang")
    List<SemestreCursus> findBySchoolIds(@Param("schoolIds") Collection<Long> schoolIds);

    @EntityGraph(attributePaths = {"niveau", "niveau.ecole"})
    List<SemestreCursus> findByNiveauIdOrderByRang(Long niveauId);

    @Override
    @EntityGraph(attributePaths = {"niveau", "niveau.ecole"})
    Optional<SemestreCursus> findById(Long id);

    boolean existsByNiveauEcoleIdAndLibelleIgnoreCaseAndIdNot(Long ecoleId, String libelle, Long id);

    @Modifying
    @Query("delete from SemestreCursus s where s.niveau.id = :niveauId")
    void deleteByNiveauId(@Param("niveauId") Long niveauId);
}
