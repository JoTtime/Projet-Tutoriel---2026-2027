package cm.saintjean.deliberation.academic.repository;

import cm.saintjean.deliberation.academic.entity.Ecole;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EcoleRepository extends JpaRepository<Ecole, Long> {

    Optional<Ecole> findByCode(String code);

    long countByActifTrue();
}
