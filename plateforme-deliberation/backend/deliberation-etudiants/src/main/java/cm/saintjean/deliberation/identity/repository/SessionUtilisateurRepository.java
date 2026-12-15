package cm.saintjean.deliberation.identity.repository;

import cm.saintjean.deliberation.identity.entity.SessionUtilisateur;
import cm.saintjean.deliberation.identity.entity.SessionUtilisateur.MotifFin;
import java.time.Instant;
import java.util.List;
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

    /** Sessions of a person not ended yet. Some may be past their end or unused for too long: the caller checks. */
    @Query("select s from SessionUtilisateur s where s.utilisateurId = :userId and s.termineeLe is null")
    List<SessionUtilisateur> findOpenOfUser(@Param("userId") Long userId);

    /** Locks the account row until the end of the transaction: two sign-ins of one person run one after the other. */
    @Query(value = "select id from utilisateur where id = :userId for update", nativeQuery = true)
    Long lockUser(@Param("userId") Long userId);
}
