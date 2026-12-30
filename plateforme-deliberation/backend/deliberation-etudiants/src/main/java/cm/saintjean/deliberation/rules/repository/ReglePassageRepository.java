package cm.saintjean.deliberation.rules.repository;

import cm.saintjean.deliberation.rules.entity.ReglePassage;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ReglePassageRepository extends JpaRepository<ReglePassage, Long> {

    /** Active candidate rules matching the cycle and starting level, filtered optionally by filière and year. */
    @Query("select r from ReglePassage r "
        + "where r.active = true "
        + "  and r.cycle.id = :cycleId "
        + "  and r.niveauDepart = :niveau "
        + "  and (r.filiere is null or r.filiere.id = :filiereId) "
        + "  and (r.anneeAcademique is null or r.anneeAcademique.id = :anneeId)")
    List<ReglePassage> findActiveCandidates(@Param("cycleId") Long cycleId,
                                            @Param("niveau") short niveau,
                                            @Param("filiereId") Long filiereId,
                                            @Param("anneeId") Long anneeId);
}
