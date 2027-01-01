package cm.saintjean.deliberation.identity.repository;

import cm.saintjean.deliberation.identity.entity.Utilisateur;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UtilisateurRepository
    extends JpaRepository<Utilisateur, Long>, JpaSpecificationExecutor<Utilisateur> {

    /** Roles and schools are loaded in the same query: the result can be used outside a transaction. */
    @EntityGraph(attributePaths = {"roles", "roles.permissions", "ecoles"})
    Optional<Utilisateur> findByLoginIgnoreCase(String login);

    /** The web and mobile apps sign in with the e-mail address (unique, checked on create and import). */
    @EntityGraph(attributePaths = {"roles", "roles.permissions", "ecoles"})
    Optional<Utilisateur> findByEmailIgnoreCase(String email);

    @Override
    @EntityGraph(attributePaths = {"roles", "roles.permissions", "ecoles"})
    Optional<Utilisateur> findById(Long id);

    boolean existsByLoginIgnoreCase(String login);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCaseAndIdNot(String email, Long id);

    long countByActif(boolean actif);

    long countByRoles_Code(String code);

    /**
     * Active users of every school, other than this one, who hold an active role granting the given permission.
     * Someone in charge of a single school does not count: he or she cannot repair what every school shares.
     */
    @Query("select count(distinct u.id) from Utilisateur u join u.roles r join r.permissions p "
        + "where u.actif = true and r.actif = true and p = :permission and u.id <> :exceptId "
        + "and size(u.ecoles) = (select count(e) from Ecole e)")
    long countOthersOfEverySchoolWith(@Param("permission") String permission, @Param("exceptId") Long exceptId);

    /** Accounts attached to every school that hold an active role granting the given permission. */
    @EntityGraph(attributePaths = {"ecoles"})
    @Query("select distinct u from Utilisateur u join u.roles r join r.permissions p "
        + "where r.actif = true and p = :permission "
        + "and size(u.ecoles) = (select count(e) from Ecole e) and size(u.ecoles) > 0")
    List<Utilisateur> findOfEverySchoolWith(@Param("permission") String permission);

    /** E-mail and school code of single-school accounts outside the given school (for e-mail domain checks). */
    @Query("select u.email, e.code from Utilisateur u join u.ecoles e "
        + "where u.email is not null and size(u.ecoles) = 1 "
        + "and (:exceptSchoolId is null or e.id <> :exceptSchoolId)")
    List<Object[]> findSingleSchoolEmailsOutside(@Param("exceptSchoolId") Long exceptSchoolId);

    // ---- dashboard figures, limited to the schools of the administrator (A3)

    @Query("select count(distinct u.id) from Utilisateur u join u.ecoles e where e.id in :schools")
    long countInSchools(@Param("schools") Collection<Long> schools);

    @Query("select count(distinct u.id) from Utilisateur u join u.ecoles e where e.id in :schools and u.actif = :actif")
    long countActiveInSchools(@Param("schools") Collection<Long> schools, @Param("actif") boolean actif);

    @Query("select count(distinct u.id) from Utilisateur u join u.ecoles e "
        + "where e.id in :schools and u.actif = true and u.derniereConnexion is null")
    long countNeverSignedInInSchools(@Param("schools") Collection<Long> schools);

    @Query("select count(distinct u.id) from Utilisateur u join u.ecoles e join u.roles r "
        + "where e.id in :schools and r.code = :role")
    long countByRoleInSchools(@Param("role") String role, @Param("schools") Collection<Long> schools);

    /** Active users affiliated with the given schools who hold a role granting the given permission. */
    @EntityGraph(attributePaths = {"roles", "roles.permissions", "ecoles"})
    @Query("select distinct u from Utilisateur u join u.ecoles e join u.roles r join r.permissions p "
        + "where e.id in :schools and u.actif = true and r.actif = true and p = :permission "
        + "order by u.nom, u.prenom")
    List<Utilisateur> findActiveInSchoolsWithPermission(@Param("schools") Collection<Long> schools,
                                                        @Param("permission") String permission);
}
