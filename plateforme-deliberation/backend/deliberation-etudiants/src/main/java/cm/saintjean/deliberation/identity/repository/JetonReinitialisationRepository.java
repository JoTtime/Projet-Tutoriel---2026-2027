package cm.saintjean.deliberation.identity.repository;

import cm.saintjean.deliberation.identity.entity.JetonReinitialisation;
import java.time.Instant;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface JetonReinitialisationRepository extends JpaRepository<JetonReinitialisation, Long> {

    Optional<JetonReinitialisation> findByJetonHash(String jetonHash);

    Optional<JetonReinitialisation> findFirstByUtilisateurIdOrderByCreeLeDesc(Long utilisateurId);

    @Modifying
    @Query("delete from JetonReinitialisation j where j.utilisateur.id = :userId")
    void deleteAllOfUser(@Param("userId") Long userId);

    @Modifying
    @Query("delete from JetonReinitialisation j where j.expireLe < :limit")
    void deleteExpiredBefore(@Param("limit") Instant limit);
}
