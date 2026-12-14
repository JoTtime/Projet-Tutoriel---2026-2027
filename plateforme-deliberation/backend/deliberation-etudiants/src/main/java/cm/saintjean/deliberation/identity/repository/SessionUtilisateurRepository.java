package cm.saintjean.deliberation.identity.repository;

import cm.saintjean.deliberation.identity.entity.SessionUtilisateur;
import cm.saintjean.deliberation.identity.entity.SessionUtilisateur.MotifFin;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SessionUtilisateurRepository extends JpaRepository<SessionUtilisateur, UUID> {

    @Modifying
    @Query("update SessionUtilisateur s set s.termineeLe = :now, s.motifFin = :motif "
        + "where s.utilisateurId = :userId and s.termineeLe is null")
    int endAllOfUser(@Param("userId") Long userId, @Param("now") Instant now, @Param("motif") MotifFin motif);

    @Modifying
    @Query("delete from SessionUtilisateur s where s.expireLe < :limit")
    void deleteExpiredBefore(@Param("limit") Instant limit);
}
