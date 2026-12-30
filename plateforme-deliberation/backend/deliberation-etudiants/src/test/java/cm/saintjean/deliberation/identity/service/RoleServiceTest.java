package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.exception.ConflictException;
import cm.saintjean.deliberation.exception.NotFoundException;
import cm.saintjean.deliberation.identity.dto.CreateRoleRequest;
import cm.saintjean.deliberation.identity.dto.PermissionResponse;
import cm.saintjean.deliberation.identity.dto.RoleResponse;
import cm.saintjean.deliberation.identity.dto.UpdateRoleRequest;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.repository.RoleRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.security.Permission;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** PB-63: who sees which roles, and who may change them. */
class RoleServiceTest {

    private final Ecole north = school(1L, "NORTH");
    private final Ecole south = school(2L, "SOUTH");
    private final Role shared = role("OFFICER", null);
    private final Role ofNorth = role("REGISTRAR", north);
    private final Role ofSouth = role("LIBRARIAN", south);
    private final AdminScope scope = mock(AdminScope.class);
    private final RoleRepository roles = mock(RoleRepository.class);
    private final UtilisateurRepository users = mock(UtilisateurRepository.class);
    private final AuditService audit = mock(AuditService.class);
    private RoleService service;

    @BeforeEach
    void setUp() {
        when(roles.findAll()).thenReturn(List.of(ofSouth, ofNorth, shared));
        EcoleRepository schools = mock(EcoleRepository.class);
        when(schools.count()).thenReturn(2L);
        when(schools.findByCode("NORTH")).thenReturn(Optional.of(north));
        when(roles.save(any(Role.class))).thenAnswer(call -> call.getArgument(0));
        when(roles.findById(10L)).thenReturn(Optional.of(shared));
        when(roles.findById(11L)).thenReturn(Optional.of(ofNorth));
        when(roles.findById(12L)).thenReturn(Optional.of(ofSouth));
        when(scope.schoolIds()).thenReturn(Set.of(1L));
        service = new RoleService(roles, users, schools, scope, audit);
    }

    @Test
    void aSchoolSeesTheSharedRolesAndItsOwnButNeverThoseOfAnotherSchool() {
        when(scope.schoolIds()).thenReturn(Set.of(1L));
        assertEquals(List.of("OFFICER", "REGISTRAR"), service.list().stream().map(RoleResponse::code).toList());
    }

    @Test
    void aSharedRoleIsReadOnlyForSomeoneWhoDoesNotManageEverySchool() {
        when(scope.schoolIds()).thenReturn(Set.of(1L));
        assertFalse(service.list().get(0).modifiable());
        assertTrue(service.list().get(1).modifiable());
    }

    @Test
    void whoeverManagesEverySchoolMayChangeThemAll() {
        when(scope.schoolIds()).thenReturn(Set.of(1L, 2L));
        assertTrue(service.list().stream().allMatch(RoleResponse::modifiable));
        assertEquals(3, service.list().size());
    }

    @Test
    void everyPermissionOfThePlatformCanBeTicked() {
        assertEquals(Arrays.stream(Permission.values()).map(Enum::name).toList(),
            service.permissions().stream().map(PermissionResponse::code).toList());
    }

    @Test
    void aNewRoleGetsACodeFromItsNameAndIsLogged() {
        when(roles.findByCode("CHEF_DE_DEPARTEMENT")).thenReturn(Optional.of(shared));
        RoleResponse created = service.create(
            new CreateRoleRequest(" Chef de département ", "north", Set.of(Permission.GENERATE_PV)));
        assertEquals("CHEF_DE_DEPARTEMENT_2", created.code());
        assertEquals("Chef de département", created.libelle());
        assertEquals("NORTH", created.ecole());
        assertEquals(List.of("GENERATE_PV"), created.permissions());
        verify(audit).logInSchool(eq(1L), eq("Role"), any(), eq("CREATE"), isNull(), any(), isNull());
    }

    @Test
    void theSameNameIsRefusedInASchoolButFreeWhenAnotherSchoolUsesIt() {
        assertThrows(ConflictException.class, () -> service.create(
            new CreateRoleRequest("registrar", "NORTH", Set.of(Permission.GENERATE_PV))));
        assertThrows(ConflictException.class, () -> service.create(
            new CreateRoleRequest("Officer", "NORTH", Set.of(Permission.GENERATE_PV))));
        assertEquals("LIBRARIAN", service.create(
            new CreateRoleRequest("LIBRARIAN", "NORTH", Set.of(Permission.GENERATE_PV))).libelle());
    }

    @Test
    void renamingARoleKeepsItsCode() {
        RoleResponse renamed = service.update(11L, new UpdateRoleRequest("Records office", Set.of(Permission.VIEW_ARCHIVES)));
        assertEquals("REGISTRAR", renamed.code());
        assertEquals("Records office", renamed.libelle());
        assertEquals(List.of("VIEW_ARCHIVES"), renamed.permissions());
        verify(audit).logInSchool(eq(1L), eq("Role"), any(), eq("UPDATE"), any(), any(), isNull());
    }

    @Test
    void theRoleOfAnotherSchoolIsReportedAsNotFound() {
        assertThrows(NotFoundException.class, () -> service.setActive(12L, false));
        assertTrue(ofSouth.isActif());
    }

    @Test
    void aSharedRoleIsNotChangedByASingleSchool() {
        assertThrows(BusinessException.class, () -> service.setActive(10L, false));
        assertThrows(BusinessException.class, () -> service.create(
            new CreateRoleRequest("For everyone", null, Set.of(Permission.GENERATE_PV))));
        assertTrue(shared.isActif());
    }

    @Test
    void aRoleInUseCannotBeDeleted() {
        when(users.countByRoles_Code("REGISTRAR")).thenReturn(3L);
        ConflictException refused = assertThrows(ConflictException.class, () -> service.delete(11L));
        assertTrue(refused.getMessage().contains("3 accounts"));
        verify(roles, never()).delete(any());
    }

    @Test
    void anUnusedRoleIsDeletedAndLogged() {
        service.delete(11L);
        verify(roles).delete(ofNorth);
        verify(audit).logInSchool(eq(1L), eq("Role"), any(), eq("DELETE"), any(), isNull(), isNull());
    }

    @Test
    void theLastRoleThatManagesTheRolesKeepsThatPermission() {
        ofNorth.setTickedPermissions(Set.of("MANAGE_ROLES", "VIEW_STATISTICS"));
        assertThrows(BusinessException.class, () -> service.update(11L,
            new UpdateRoleRequest("REGISTRAR", Set.of(Permission.VIEW_STATISTICS))));
        ofNorth.setTickedPermissions(Set.of("MANAGE_ROLES"));
        assertThrows(BusinessException.class, () -> service.setActive(11L, false));
    }

    @Test
    void itCanLoseItWhenAnotherActiveAccountStillManagesTheRoles() {
        ofNorth.setTickedPermissions(Set.of("MANAGE_ROLES"));
        when(users.countActiveWithPermission("MANAGE_ROLES")).thenReturn(1L);
        assertFalse(service.setActive(11L, false).actif());
    }

    private static Role role(String code, Ecole school) {
        return new Role(code, code, school, ClientType.WEB, "/", Set.of("VIEW_STATISTICS"));
    }

    private static Ecole school(long id, String code) {
        Ecole school = mock(Ecole.class);
        when(school.getId()).thenReturn(id);
        when(school.getCode()).thenReturn(code);
        return school;
    }
}
