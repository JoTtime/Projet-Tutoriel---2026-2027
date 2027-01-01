package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.entity.Ecole;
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
import cm.saintjean.deliberation.security.UserPrincipal;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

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
        when(roles.save(any(Role.class))).thenAnswer(call -> call.getArgument(0));
        when(roles.findById(10L)).thenReturn(Optional.of(shared));
        when(roles.findById(11L)).thenReturn(Optional.of(ofNorth));
        when(roles.findById(12L)).thenReturn(Optional.of(ofSouth));
        manages(north);
        signedInWith("SCHOOL_MANAGER", "MANAGE_ROLES");
        service = new RoleService(roles, users, scope, audit);
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    /** Schools of the signed-in person. */
    private void manages(Ecole... own) {
        when(scope.schools()).thenReturn(Set.of(own));
        Set<Long> ids = new HashSet<>();
        for (Ecole school : own) {
            ids.add(school.getId());
        }
        when(scope.schoolIds()).thenReturn(ids);
        when(scope.managesEverySchool()).thenReturn(own.length == 2);
    }

    private static void signedInWith(String role, String... permissions) {
        UserPrincipal person = new UserPrincipal(7L, "someone", "hash", true, true, List.of(role), List.of(permissions), 0, false);
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(person, null, person.getAuthorities()));
    }

    @Test
    void aSchoolSeesTheSharedRolesAndItsOwnButNeverThoseOfAnotherSchool() {
        assertEquals(List.of("OFFICER", "REGISTRAR"), service.list().stream().map(RoleResponse::code).toList());
    }

    @Test
    void aSharedRoleIsReadOnlyForSomeoneWhoDoesNotManageEverySchool() {
        assertFalse(service.list().get(0).modifiable());
        assertTrue(service.list().get(1).modifiable());
    }

    @Test
    void whoeverManagesEverySchoolMayChangeThemAll() {
        manages(north, south);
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
            new CreateRoleRequest(" Chef de département ", Set.of(Permission.GENERATE_PV)));
        assertEquals("CHEF_DE_DEPARTEMENT_2", created.code());
        assertEquals("Chef de département", created.libelle());
        assertEquals("NORTH", created.ecole());
        assertEquals(List.of("GENERATE_PV"), created.permissions());
        verify(audit).logInSchool(eq(1L), eq("Role"), any(), eq("CREATE"), isNull(), any(), isNull());
    }

    @Test
    void theSameNameIsRefusedInASchoolButFreeWhenAnotherSchoolUsesIt() {
        assertThrows(ConflictException.class, () -> service.create(
            new CreateRoleRequest("registrar", Set.of(Permission.GENERATE_PV))));
        assertThrows(ConflictException.class, () -> service.create(
            new CreateRoleRequest("Officer", Set.of(Permission.GENERATE_PV))));
        assertEquals("LIBRARIAN", service.create(
            new CreateRoleRequest("LIBRARIAN", Set.of(Permission.GENERATE_PV))).libelle());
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
    void savingARoleWithoutChangingItIsNotLogged() {
        UpdateRoleRequest records = new UpdateRoleRequest("Records office", Set.of(Permission.VIEW_ARCHIVES));
        service.update(11L, records);
        service.update(11L, records);

        verify(audit, times(1)).logInSchool(any(), any(), any(), eq("UPDATE"), any(), any(), any());
    }

    @Test
    void theRoleOfAnotherSchoolIsReportedAsNotFound() {
        assertThrows(NotFoundException.class, () -> service.setActive(12L, false));
        assertTrue(ofSouth.isActif());
    }

    @Test
    void aSharedRoleIsNotChangedByASingleSchool() {
        assertThrows(BusinessException.class, () -> service.setActive(10L, false));
        assertTrue(shared.isActif());
    }

    @Test
    void theSchoolOfANewRoleComesFromTheAccount() {
        CreateRoleRequest request = new CreateRoleRequest("Dean", Set.of(Permission.GENERATE_PV));
        assertEquals("NORTH", service.create(request).ecole());

        manages(north, south);
        assertNull(service.create(request).ecole(), "whoever manages every school creates a default role");
    }

    @Test
    void anAccountInSeveralSchoolsButNotAllCreatesNoRole() {
        when(scope.schools()).thenReturn(Set.of());
        assertThrows(BusinessException.class, () -> service.create(
            new CreateRoleRequest("Dean", Set.of(Permission.GENERATE_PV))));
    }

    @Test
    void withinASchoolNobodyGivesAnAdministrationPermissionHeDoesNotHave() {
        assertThrows(BusinessException.class, () -> service.create(
            new CreateRoleRequest("Dean", Set.of(Permission.MANAGE_USERS))));
        assertThrows(BusinessException.class, () -> service.update(11L,
            new UpdateRoleRequest("REGISTRAR", Set.of(Permission.MANAGE_RULES))));
        assertEquals(2, service.create(
            new CreateRoleRequest("Deputy", Set.of(Permission.MANAGE_ROLES, Permission.DECIDE))).permissions().size());
        assertFalse(offered("MANAGE_USERS"));
        assertTrue(offered("MANAGE_ROLES"));
        assertTrue(offered("DECIDE"));

        manages(north, south);
        assertTrue(offered("MANAGE_USERS"));
    }

    private boolean offered(String permission) {
        return service.permissions().stream().anyMatch(p -> p.code().equals(permission) && p.accordable());
    }

    @Test
    void aRoleKeepsTheAdministrationPermissionsItAlreadyHas() {
        ofNorth.setTickedPermissions(Set.of("MANAGE_RULES"));
        RoleResponse renamed = service.update(11L, new UpdateRoleRequest("Office", Set.of(Permission.MANAGE_RULES)));
        assertEquals(List.of("MANAGE_RULES"), renamed.permissions());
    }

    @Test
    void withinASchoolNobodyChangesHisOwnRole() {
        signedInWith("REGISTRAR", "MANAGE_ROLES");
        assertFalse(service.list().get(1).modifiable());
        assertThrows(BusinessException.class, () -> service.update(11L,
            new UpdateRoleRequest("REGISTRAR", Set.of(Permission.DECIDE))));
        assertThrows(BusinessException.class, () -> service.setActive(11L, false));
        assertThrows(BusinessException.class, () -> service.delete(11L));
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
        when(users.countOthersOfEverySchoolWith(eq("MANAGE_ROLES"), any())).thenReturn(1L);
        assertFalse(service.setActive(11L, false).actif());
    }

    @Test
    void copySchoolRolesCopiesOnlyActiveRolesOwnedBySourceWithFreshCodes() {
        when(roles.saveAndFlush(any(Role.class))).thenAnswer(call -> call.getArgument(0));
        Role inactiveOfNorth = role("OLD_ROLE", north);
        inactiveOfNorth.setActif(false);
        when(roles.findAll()).thenReturn(List.of(shared, ofNorth, inactiveOfNorth, ofSouth));
        when(roles.findByCode("REGISTRAR")).thenReturn(Optional.of(ofNorth));

        Ecole third = school(3L, "EAST");
        long copied = service.copySchoolRoles(north, third);

        assertEquals(1L, copied);
        verify(roles).saveAndFlush(any(Role.class));
        verify(audit).logInSchool(eq(3L), eq("Role"), any(), eq("CREATE"), isNull(), any(), isNull());
    }

    private static Role role(String code, Ecole school) {
        return new Role(code, code, school, ClientType.WEB, "/", Set.of("VIEW_STATISTICS"));
    }

    private static Ecole school(long id, String code) {
        Ecole school = mock(Ecole.class);
        when(school.getId()).thenReturn(id);
        when(school.getCode()).thenReturn(code);
        when(school.isActif()).thenReturn(true);
        return school;
    }
}
