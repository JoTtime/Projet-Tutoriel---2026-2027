package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.identity.dto.UpdateUserRequest;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.RoleRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import java.util.HashSet;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

/** PB-02: the safety rules of the administrator follow the permission MANAGE_USERS, whatever the role is called. */
class AdministratorRulesTest {

    private final Role direction = role("DIRECTION", "MANAGE_USERS");
    private final Role teacher = role("ENSEIGNANT", "DECIDE");
    private UtilisateurRepository users;
    private UserService service;

    @BeforeEach
    void setUp() {
        users = mock(UtilisateurRepository.class);
        when(users.save(any(Utilisateur.class))).thenAnswer(call -> call.getArgument(0));
        RoleRepository roles = mock(RoleRepository.class);
        when(roles.findByCode("DIRECTION")).thenReturn(Optional.of(direction));
        when(roles.findByCode("ENSEIGNANT")).thenReturn(Optional.of(teacher));
        Ecole school = mock(Ecole.class);
        when(school.getCode()).thenReturn("SJI");
        when(school.isActif()).thenReturn(true);
        EcoleRepository schools = mock(EcoleRepository.class);
        when(schools.findByCode("SJI")).thenReturn(Optional.of(school));
        service = new UserService(users, roles, schools, mock(PasswordEncoder.class), mock(AuditService.class),
            new UserMapper(), mock(CredentialMailService.class), mock(AdminScope.class));
    }

    @Test
    void theLastActiveAdministratorCannotBeDeactivated() {
        account(1L, direction);
        when(users.countOthersOfEverySchoolWith(eq("MANAGE_USERS"), any())).thenReturn(0L);
        assertThrows(BusinessException.class, () -> service.setActive(1L, false));
        verify(users, never()).save(any());
    }

    @Test
    void anotherActiveAdministratorIsEnoughToDeactivateOne() {
        account(1L, direction);
        when(users.countOthersOfEverySchoolWith(eq("MANAGE_USERS"), any())).thenReturn(1L);
        assertFalse(service.setActive(1L, false).actif());
    }

    @Test
    void anOrdinaryAccountIsDeactivatedFreely() {
        account(2L, teacher);
        assertFalse(service.setActive(2L, false).actif());
    }

    @Test
    void theAdministratorRoleCannotBeGivenToAnExistingAccount() {
        account(2L, teacher);
        BusinessException refused = assertThrows(BusinessException.class, () -> service.update(2L,
            new UpdateUserRequest("Nom", "Prenom", "person@demo.local", Set.of("DIRECTION"), Set.of("SJI"))));
        assertTrue(refused.getMessage().contains("single administrator"));
    }

    @Test
    void aDeactivatedRoleIsNoLongerGivenButWhoeverHasItKeepsIt() {
        when(teacher.isActif()).thenReturn(false);
        account(2L, role("LECTEUR", "VIEW_ARCHIVES"));
        UpdateUserRequest request = new UpdateUserRequest("Nom", "Prenom", "person@demo.local", Set.of("ENSEIGNANT"), Set.of("SJI"));
        assertTrue(assertThrows(BusinessException.class, () -> service.update(2L, request)).getMessage().contains("deactivated"));
        account(3L, teacher);
        assertTrue(service.update(3L, request).roles().contains("ENSEIGNANT"));
    }

    @Test
    void theRoleOfASchoolIsNotGivenInAnotherSchool() {
        Ecole other = mock(Ecole.class);
        when(other.getCode()).thenReturn("OTHER");
        when(teacher.getEcole()).thenReturn(other);
        account(2L, role("LECTEUR", "VIEW_ARCHIVES"));
        assertTrue(assertThrows(BusinessException.class, () -> service.update(2L,
            new UpdateUserRequest("Nom", "Prenom", "person@demo.local", Set.of("ENSEIGNANT"), Set.of("SJI"))))
            .getMessage().contains("another school"));
    }

    @Test
    void theLastAccountThatManagesTheRolesIsKept() {
        account(4L, role("RESPONSABLE", "MANAGE_ROLES"));
        when(users.countOthersOfEverySchoolWith(eq("MANAGE_ROLES"), any())).thenReturn(0L);
        assertThrows(BusinessException.class, () -> service.setActive(4L, false));
        assertThrows(BusinessException.class, () -> service.delete(4L));
        assertThrows(BusinessException.class, () -> service.update(4L,
            new UpdateUserRequest("Nom", "Prenom", "person@demo.local", Set.of("ENSEIGNANT"), Set.of("SJI"))));
        when(users.countOthersOfEverySchoolWith(eq("MANAGE_ROLES"), any())).thenReturn(1L);
        assertFalse(service.setActive(4L, false).actif());
    }

    @Test
    void existingAccountInDeactivatedSchoolCanStillBeEditedButMovingIntoItIsRefused() {
        Ecole inactive = mock(Ecole.class);
        when(inactive.getCode()).thenReturn("SJI");
        when(inactive.isActif()).thenReturn(false);
        EcoleRepository schools = mock(EcoleRepository.class);
        when(schools.findByCode("SJI")).thenReturn(Optional.of(inactive));
        RoleRepository roles = mock(RoleRepository.class);
        when(roles.findByCode("ENSEIGNANT")).thenReturn(Optional.of(teacher));
        UserService svc = new UserService(users, roles, schools, mock(PasswordEncoder.class), mock(AuditService.class),
            new UserMapper(), mock(CredentialMailService.class), mock(AdminScope.class));

        // Account already in inactive school can be edited
        Utilisateur existing = new Utilisateur();
        ReflectionTestUtils.setField(existing, "id", 10L);
        existing.setLogin("acc10");
        existing.setActif(true);
        existing.setRoles(new HashSet<>(Set.of(teacher)));
        existing.setEcoles(new HashSet<>(Set.of(inactive)));
        when(users.findById(10L)).thenReturn(Optional.of(existing));
        assertEquals("New", svc.update(10L,
            new UpdateUserRequest("New", "Name", "acc10@demo.local", Set.of("ENSEIGNANT"), Set.of("SJI"))).nom());

        // Account NOT in inactive school cannot be moved into it
        account(11L, teacher);
        assertThrows(BusinessException.class, () -> svc.update(11L,
            new UpdateUserRequest("Nom", "Prenom", "acc11@demo.local", Set.of("ENSEIGNANT"), Set.of("SJI"))));
    }

    @Test
    void theLastAccountThatManagesSchoolsCannotBeRemovedOrStrippedOfSchools() {
        Ecole sji = mock(Ecole.class);
        when(sji.getCode()).thenReturn("SJI");
        when(sji.isActif()).thenReturn(true);
        Ecole sjm = mock(Ecole.class);
        when(sjm.getCode()).thenReturn("SJM");
        when(sjm.isActif()).thenReturn(true);
        EcoleRepository schools = mock(EcoleRepository.class);
        when(schools.findByCode("SJI")).thenReturn(Optional.of(sji));
        when(schools.findByCode("SJM")).thenReturn(Optional.of(sjm));
        when(schools.findAll()).thenReturn(java.util.List.of(sji, sjm));

        Role schoolAdmin = role("SCHOOL_ADMIN", "MANAGE_SCHOOLS");
        RoleRepository roles = mock(RoleRepository.class);
        when(roles.findByCode("SCHOOL_ADMIN")).thenReturn(Optional.of(schoolAdmin));
        when(roles.findByCode("ENSEIGNANT")).thenReturn(Optional.of(teacher));

        UserService svc = new UserService(users, roles, schools, mock(PasswordEncoder.class), mock(AuditService.class),
            new UserMapper(), mock(CredentialMailService.class), mock(AdminScope.class));

        Utilisateur manager = new Utilisateur();
        ReflectionTestUtils.setField(manager, "id", 20L);
        manager.setLogin("schooladmin");
        manager.setActif(true);
        manager.setRoles(new HashSet<>(Set.of(schoolAdmin)));
        manager.setEcoles(new HashSet<>(Set.of(sji, sjm)));
        when(users.findById(20L)).thenReturn(Optional.of(manager));
        when(users.countOthersOfEverySchoolWith(eq("MANAGE_SCHOOLS"), any())).thenReturn(0L);

        assertThrows(BusinessException.class, () -> svc.setActive(20L, false));
        assertThrows(BusinessException.class, () -> svc.delete(20L));
        // Removing MANAGE_SCHOOLS role is refused
        assertThrows(BusinessException.class, () -> svc.update(20L,
            new UpdateUserRequest("Nom", "Prenom", "sa@demo.local", Set.of("ENSEIGNANT"), Set.of("SJI", "SJM"))));
        // Removing one school so it no longer covers every school is refused
        assertThrows(BusinessException.class, () -> svc.update(20L,
            new UpdateUserRequest("Nom", "Prenom", "sa@demo.local", Set.of("SCHOOL_ADMIN"), Set.of("SJI"))));
        // Keeping every school and the role succeeds
        assertEquals(2, svc.update(20L,
            new UpdateUserRequest("Nom", "Prenom", "sa@demo.local", Set.of("SCHOOL_ADMIN"), Set.of("SJI", "SJM"))).ecoles().size());
    }

    private void account(long id, Role role) {
        Utilisateur user = new Utilisateur();
        ReflectionTestUtils.setField(user, "id", id);
        user.setLogin("account" + id);
        user.setActif(true);
        user.setRoles(new HashSet<>(Set.of(role)));
        when(users.findById(id)).thenReturn(Optional.of(user));
    }

    private static Role role(String code, String permission) {
        Role role = mock(Role.class);
        when(role.getCode()).thenReturn(code);
        when(role.getPermissions()).thenReturn(Set.of(permission));
        when(role.isActif()).thenReturn(true);
        return role;
    }
}
