package cm.saintjean.deliberation.identity.repository;

import cm.saintjean.deliberation.identity.entity.Role;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RoleRepository extends JpaRepository<Role, Long> {

    Optional<Role> findByCode(String code);

    /** The permissions are loaded in the same query. */
    @Override
    @EntityGraph(attributePaths = "permissions")
    List<Role> findAll();
}
