package cm.saintjean.deliberation.identity.entity;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Set;
import org.junit.jupiter.api.Test;

/** PB-63: a deactivated role gives nothing, and gets its permissions back when it is activated again. */
class RoleTest {

    private final Role role = new Role("REGISTRAR", "Registrar", null, ClientType.WEB, "/",
        Set.of("VIEW_ARCHIVES", "GENERATE_PV"));

    @Test
    void aDeactivatedRoleGivesNoPermission() {
        role.setActif(false);
        assertEquals(Set.of(), role.getPermissions());
        assertEquals(Set.of("VIEW_ARCHIVES", "GENERATE_PV"), role.getTickedPermissions());
    }

    @Test
    void activatingItAgainGivesThePermissionsBack() {
        role.setActif(false);
        role.setActif(true);
        assertEquals(Set.of("VIEW_ARCHIVES", "GENERATE_PV"), role.getPermissions());
    }

    @Test
    void tickingReplacesThePermissions() {
        role.setTickedPermissions(Set.of("GENERATE_PV", "VIEW_AUDIT"));
        assertEquals(Set.of("GENERATE_PV", "VIEW_AUDIT"), role.getPermissions());
    }
}
