package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.identity.dto.PermissionResponse;
import cm.saintjean.deliberation.identity.dto.RoleResponse;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.repository.RoleRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.security.Permission;
import java.util.Arrays;
import java.util.List;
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
    private RoleService service;

    @BeforeEach
    void setUp() {
        RoleRepository roles = mock(RoleRepository.class);
        when(roles.findAll()).thenReturn(List.of(ofSouth, ofNorth, shared));
        EcoleRepository schools = mock(EcoleRepository.class);
        when(schools.count()).thenReturn(2L);
        service = new RoleService(roles, mock(UtilisateurRepository.class), schools, scope);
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
