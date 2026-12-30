package cm.saintjean.deliberation.academic.repository;

import cm.saintjean.deliberation.academic.entity.Classe;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ClasseRepository extends JpaRepository<Classe, Long> {

    boolean existsByLibelleIgnoreCase(String libelle);

    boolean existsByLibelleIgnoreCaseAndIdNot(String libelle, Long id);

    @EntityGraph(attributePaths = {"cycle", "cycle.ecole", "filiere", "specialite", "specialite.filiere"})
    @Query("select c from Classe c where c.cycle.ecole.id in :schoolIds "
        + "order by c.cycle.ecole.code, c.cycle.code, c.niveau, c.libelle")
    List<Classe> findBySchoolIds(@Param("schoolIds") Collection<Long> schoolIds);

    @Override
    @EntityGraph(attributePaths = {"cycle", "cycle.ecole", "filiere", "specialite", "specialite.filiere"})
    Optional<Classe> findById(Long id);
}
