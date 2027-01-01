package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.identity.dto.CreateUserRequest;
import cm.saintjean.deliberation.identity.dto.UpdateUserRequest;
import cm.saintjean.deliberation.identity.dto.UserCreatedResponse;
import cm.saintjean.deliberation.identity.dto.UserResponse;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.RoleRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

/** PB-04: assigning multiple roles (web and/or mobile) and one or more schools to a user. */
class UserAssignmentRulesTest {

    private Ecole alpha;
    private Ecole beta;
    private Ecole gamma;
    private Role officer;
    private Role auditor;
    private Role jury;
    private Role alphaOnly;
    private Role direction;
    private UtilisateurRepository users;
    private UserService service;

    @BeforeEach
    void setUp() {
        alpha = school("ALPHA", "alpha.edu");
        beta = school("BETA", "beta.edu");
        gamma = school("GAMMA", null);

        officer = role("OFFICER", ClientType.WEB, null, "IMPORT_MARKS");
        auditor = role("AUDITOR", ClientType.WEB, null, "VIEW_AUDIT");
        jury = role("JURY_M", ClientType.MOBILE, null, "DECIDE");
        alphaOnly = role("ALPHA_COORD", ClientType.WEB, alpha, "IMPORT_MARKS");
        direction = role("DIRECTION", ClientType.WEB, null, "MANAGE_USERS", "MANAGE_ROLES", "MANAGE_SCHOOLS");

        users = mock(UtilisateurRepository.class);
        when(users.save(any(Utilisateur.class))).thenAnswer(call -> {
            Utilisateur u = call.getArgument(0);
            if (u.getId() == null) {
                ReflectionTestUtils.setField(u, "id", 42L);
            }
            return u;
        });

        RoleRepository roles = mock(RoleRepository.class);
        for (Role r : List.of(officer, auditor, jury, alphaOnly, direction)) {
            when(roles.findByCode(r.getCode())).thenReturn(Optional.of(r));
        }

        EcoleRepository schools = mock(EcoleRepository.class);
        for (Ecole s : List.of(alpha, beta, gamma)) {
            when(schools.findByCode(s.getCode())).thenReturn(Optional.of(s));
        }
        when(schools.findAll()).thenReturn(List.of(alpha, beta, gamma));

        PasswordEncoder encoder = mock(PasswordEncoder.class);
        when(encoder.encode(any())).thenReturn("hashed");
        CredentialMailService mail = mock(CredentialMailService.class);
        when(mail.sendWelcome(any(), any())).thenReturn(true);

        service = new UserService(users, roles, schools, encoder, mock(AuditService.class),
            new UserMapper(), mail, mock(AdminScope.class));
    }

    @Test
    void atLeastOneRoleAndOneSchoolAreRequired() {
        assertDoesNotThrow(() -> UserService.assertRolesAndSchoolsPresent(Set.of(jury), Set.of(alpha)));
        assertDoesNotThrow(() -> UserService.assertRolesAndSchoolsPresent(Set.of(officer, jury), Set.of(alpha, beta)));
        assertTrue(assertThrows(BusinessException.class,
            () -> UserService.assertRolesAndSchoolsPresent(Set.of(), Set.of(alpha))).getMessage().contains("role"));
        assertTrue(assertThrows(BusinessException.class,
            () -> UserService.assertRolesAndSchoolsPresent(Set.of(officer), Set.of())).getMessage().contains("school"));
    }

    @Test
    void createAcceptsMultipleRolesIncludingWebAndMobileAndMultipleSchools() {
        UserCreatedResponse created = service.create(new CreateUserRequest(
            null, "Nkoulou", "Jean", "j.nkoulou@alpha.edu",
            Set.of("OFFICER", "AUDITOR", "JURY_M"),
            Set.of("ALPHA", "BETA")));

        assertEquals(List.of("AUDITOR", "JURY_M", "OFFICER"), created.user().roles());
        assertEquals(List.of("ALPHA", "BETA"), created.user().ecoles());
    }

    @Test
    void schoolScopedRoleIsAllowedWhenItsSchoolIsIncludedAndRefusedWhenRemoved() {
        Utilisateur existing = new Utilisateur();
        ReflectionTestUtils.setField(existing, "id", 10L);
        existing.setLogin("coord@alpha.edu");
        existing.setEmail("coord@alpha.edu");
        existing.setActif(true);
        existing.setRoles(new HashSet<>(Set.of(alphaOnly, auditor)));
        existing.setEcoles(new HashSet<>(Set.of(alpha, beta)));
        when(users.findById(10L)).thenReturn(Optional.of(existing));

        // ALPHA is in {ALPHA, BETA}, so ALPHA_COORD is valid alongside AUDITOR
        UserResponse kept = service.update(10L, new UpdateUserRequest(
            "Coord", "Anne", "coord@alpha.edu", Set.of("ALPHA_COORD", "AUDITOR"), Set.of("ALPHA", "BETA")));
        assertEquals(List.of("ALPHA_COORD", "AUDITOR"), kept.roles());
        assertEquals(List.of("ALPHA", "BETA"), kept.ecoles());

        // Removing ALPHA while keeping ALPHA_COORD must be refused
        BusinessException refused = assertThrows(BusinessException.class, () -> service.update(10L,
            new UpdateUserRequest("Coord", "Anne", "coord@gmail.com", Set.of("ALPHA_COORD", "AUDITOR"), Set.of("BETA", "GAMMA"))));
        assertTrue(refused.getMessage().contains("another school"));
    }

    @Test
    void multiSchoolEmailDomainMustIncludeTheMatchingSchool() {
        // @alpha.edu with BETA + GAMMA (missing ALPHA) is refused
        BusinessException refused = assertThrows(BusinessException.class, () -> service.create(new CreateUserRequest(
            null, "Mbarga", "Luc", "l.mbarga@alpha.edu",
            Set.of("AUDITOR"), Set.of("BETA", "GAMMA"))));
        assertTrue(refused.getMessage().contains("include the school ALPHA"), refused.getMessage());

        // @alpha.edu with ALPHA + GAMMA is accepted
        UserCreatedResponse ok = service.create(new CreateUserRequest(
            null, "Mbarga", "Luc", "l.mbarga@alpha.edu",
            Set.of("AUDITOR"), Set.of("ALPHA", "GAMMA")));
        assertEquals(List.of("ALPHA", "GAMMA"), ok.user().ecoles());
    }

    @Test
    void singleAdministratorRuleStillBlocksGrantingManageUsersAlongsideOtherRoles() {
        BusinessException refused = assertThrows(BusinessException.class, () -> service.create(new CreateUserRequest(
            null, "Second", "Admin", "second@demo.local",
            Set.of("AUDITOR", "DIRECTION"), Set.of("ALPHA", "BETA"))));
        assertTrue(refused.getMessage().contains("single administrator"));
    }

    private static Role role(String code, ClientType client, Ecole school, String... permissions) {
        Role role = mock(Role.class);
        when(role.getCode()).thenReturn(code);
        when(role.getLibelle()).thenReturn(code);
        when(role.getClient()).thenReturn(client);
        when(role.getEcole()).thenReturn(school);
        when(role.getPermissions()).thenReturn(Set.of(permissions));
        when(role.isActif()).thenReturn(true);
        return role;
    }

    private static Ecole school(String code, String domain) {
        Ecole school = new Ecole(code, "School " + code);
        school.setDomaineEmail(domain);
        return school;
    }
}
