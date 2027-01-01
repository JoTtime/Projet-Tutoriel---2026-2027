package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.identity.entity.Role;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** An account has exactly one role and one school; only the single Administrator account serves every school. */
class OneRoleOneSchoolTest {

    private static Role role(String code, String... permissions) {
        Role role = mock(Role.class);
        when(role.getCode()).thenReturn(code);
        when(role.getPermissions()).thenReturn(Set.of(permissions));
        return role;
    }

    private static Ecole school(String code) {
        Ecole school = mock(Ecole.class);
        when(school.getCode()).thenReturn(code);
        when(school.isActif()).thenReturn(true);
        return school;
    }

    @Test
    void oneRoleAndOneSchoolIsAccepted() {
        assertDoesNotThrow(() -> UserService.assertOneRoleOneSchool(Set.of(role("JURY")), Set.of(school("SJI"))));
    }

    @Test
    void twoRolesAreRefused() {
        BusinessException ex = assertThrows(BusinessException.class,
            () -> UserService.assertOneRoleOneSchool(Set.of(role("JURY"), role("GESTIONNAIRE")), Set.of(school("SJI"))));
        assertTrue(ex.getMessage().contains("exactly one role"));
    }

    @Test
    void noRoleIsRefused() {
        assertThrows(BusinessException.class, () -> UserService.assertOneRoleOneSchool(Set.of(), Set.of(school("SJI"))));
    }

    @Test
    void twoSchoolsAreRefusedForAnOrdinaryAccount() {
        BusinessException ex = assertThrows(BusinessException.class,
            () -> UserService.assertOneRoleOneSchool(Set.of(role("GESTIONNAIRE")), Set.of(school("SJI"), school("SJM"))));
        assertTrue(ex.getMessage().contains("exactly one school"));
    }

    @Test
    void noSchoolIsRefused() {
        assertThrows(BusinessException.class, () -> UserService.assertOneRoleOneSchool(Set.of(role("JURY")), Set.of()));
    }

    @Test
    void theSingleAdministratorAccountKeepsBothSchools() {
        assertDoesNotThrow(() ->
            UserService.assertOneRoleOneSchool(Set.of(role("ADMIN", "MANAGE_USERS")), Set.of(school("SJI"), school("SJM"))));
    }

    @Test
    void thePermissionMakesTheAdministratorNotTheNameOfTheRole() {
        assertDoesNotThrow(() ->
            UserService.assertOneRoleOneSchool(Set.of(role("DIRECTION", "MANAGE_USERS")), Set.of(school("SJI"), school("SJM"))));
        assertThrows(BusinessException.class, () ->
            UserService.assertOneRoleOneSchool(Set.of(role("ADMIN")), Set.of(school("SJI"), school("SJM"))));
    }
}
