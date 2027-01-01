package cm.saintjean.deliberation.academic.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.dto.CreateSchoolRequest;
import cm.saintjean.deliberation.academic.dto.MySchoolsResponse;
import cm.saintjean.deliberation.academic.dto.SchoolResponse;
import cm.saintjean.deliberation.academic.dto.UpdateSchoolRequest;
import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.academic.entity.EcoleLogo;
import cm.saintjean.deliberation.academic.entity.SchoolColor;
import cm.saintjean.deliberation.academic.repository.EcoleLogoRepository;
import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.exception.ConflictException;
import cm.saintjean.deliberation.exception.NotFoundException;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.identity.service.AdminScope;
import cm.saintjean.deliberation.security.Permission;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;

/** PB-64: create, edit and deactivate schools, with domain, contact and scope checks. */
class SchoolServiceTest {

    private EcoleRepository schools;
    private EcoleLogoRepository logos;
    private UtilisateurRepository users;
    private AdminScope scope;
    private AuditService audit;
    private JdbcTemplate jdbc;
    private SchoolService service;

    private Ecole alpha;
    private Ecole beta;

    @BeforeEach
    void setUp() {
        schools = mock(EcoleRepository.class);
        logos = mock(EcoleLogoRepository.class);
        users = mock(UtilisateurRepository.class);
        scope = mock(AdminScope.class);
        audit = mock(AuditService.class);
        jdbc = mock(JdbcTemplate.class);
        service = new SchoolService(schools, logos, users, scope, audit, jdbc);

        alpha = school(1L, "ALPHA", "Alpha Institute", SchoolColor.BLUE, "alpha");
        beta = school(2L, "BETA", "Beta School", SchoolColor.RED, "beta.edu");

        when(schools.findAll()).thenReturn(new ArrayList<>(List.of(alpha, beta)));
        when(schools.findById(1L)).thenReturn(Optional.of(alpha));
        when(schools.findById(2L)).thenReturn(Optional.of(beta));
        when(schools.countByActifTrue()).thenReturn(2L);
        when(schools.saveAndFlush(any(Ecole.class))).thenAnswer(call -> {
            Ecole e = call.getArgument(0);
            if (e.getId() == null) {
                ReflectionTestUtils.setField(e, "id", 3L);
            }
            return e;
        });

        when(logos.findAllById(any())).thenReturn(List.of());
        when(logos.findById(any())).thenReturn(Optional.empty());
        when(users.findOfEverySchoolWith(Permission.MANAGE_SCHOOLS.name())).thenReturn(List.of());
        when(users.findSingleSchoolEmailsOutside(any())).thenReturn(List.of());

        when(scope.schools()).thenReturn(Set.of(beta, alpha));
        when(scope.managesEverySchool()).thenReturn(true);
        when(scope.contains(alpha)).thenReturn(true);
        when(scope.contains(beta)).thenReturn(true);
    }

    @Test
    void listsSchoolsSortedByCodeWithLogoAndMySchools() {
        EcoleLogo logo = new EcoleLogo(1L, "image/png", new byte[] {1, 2, 3});
        when(logos.findAllById(any())).thenReturn(List.of(logo));

        List<SchoolResponse> list = service.list();
        assertEquals(List.of("ALPHA", "BETA"), list.stream().map(SchoolResponse::code).toList());
        assertTrue(list.get(0).logo().startsWith("data:image/png;base64,"));
        assertNull(list.get(1).logo());
        assertTrue(list.get(0).modifiable());

        MySchoolsResponse mine = service.mySchools();
        assertTrue(mine.everySchool());
        assertEquals(List.of("ALPHA", "BETA"), mine.schools().stream().map(MySchoolsResponse.MySchoolItem::code).toList());
        assertEquals(SchoolColor.RED, mine.schools().get(1).couleur());
    }

    @Test
    void createsSchoolNormalizesFieldsAttachesEverySchoolManagersAndLogsAudit() {
        Utilisateur platformAdmin = new Utilisateur();
        platformAdmin.setEcoles(new HashSet<>(Set.of(alpha, beta)));
        when(users.findOfEverySchoolWith(Permission.MANAGE_SCHOOLS.name())).thenReturn(List.of(platformAdmin));

        SchoolResponse created = service.create(new CreateSchoolRequest(
            " gamma-1 ", "  Gamma Faculty  ", SchoolColor.GREEN, " @Gamma.Edu ",
            " Contact@Gamma.Edu ", " +237 (6) 77-88.99 ", "  BP 123  "));

        assertEquals(3L, created.id());
        assertEquals("GAMMA-1", created.code());
        assertEquals("Gamma Faculty", created.libelle());
        assertEquals(SchoolColor.GREEN, created.couleur());
        assertEquals("gamma.edu", created.domaineEmail());
        assertEquals("contact@gamma.edu", created.email());
        assertEquals("+237 (6) 77-88.99", created.telephone());
        assertEquals("BP 123", created.adresse());
        assertTrue(created.actif());
        assertEquals(3, platformAdmin.getEcoles().size());
        verify(users).save(platformAdmin);
        verify(audit).logInSchool(eq(3L), eq("Ecole"), eq(3L), eq("CREATE"), isNull(), any(), isNull());
    }

    @Test
    void blankOptionalFieldsAreStoredAsNull() {
        SchoolResponse created = service.create(new CreateSchoolRequest(
            "GAMMA", "Gamma Faculty", null, "   ", "  ", "", "   "));

        assertEquals(SchoolColor.BLUE, created.couleur());
        assertNull(created.domaineEmail());
        assertNull(created.email());
        assertNull(created.telephone());
        assertNull(created.adresse());
    }

    @Test
    void refusesWriteWhenCallerDoesNotManageEverySchool() {
        doThrow(new BusinessException("The settings of a school can only be changed by someone who manages every school"))
            .when(scope).assertManagesEverySchool("The settings of a school");

        assertThrows(BusinessException.class, () -> service.create(
            new CreateSchoolRequest("GAMMA", "Gamma", SchoolColor.TEAL, null, null, null, null)));
        assertThrows(BusinessException.class, () -> service.update(1L,
            new UpdateSchoolRequest("ALPHA", "Alpha", SchoolColor.TEAL, null, null, null, null)));
        assertThrows(BusinessException.class, () -> service.setActive(1L, false));
        verify(schools, never()).saveAndFlush(any());
    }

    @Test
    void refusesUnknownOrOutsideSchoolWith404() {
        when(schools.findById(99L)).thenReturn(Optional.empty());
        assertThrows(NotFoundException.class, () -> service.update(99L,
            new UpdateSchoolRequest("GAMMA", "Gamma", SchoolColor.BLUE, null, null, null, null)));

        when(scope.contains(beta)).thenReturn(false);
        assertThrows(NotFoundException.class, () -> service.setActive(2L, false));
    }

    @Test
    void refusesInvalidCodeDuplicateCodeAndDuplicateNameIgnoringCaseAndAccents() {
        assertThrows(BusinessException.class, () -> service.create(
            new CreateSchoolRequest("A", "Too short", SchoolColor.BLUE, null, null, null, null)));
        assertThrows(BusinessException.class, () -> service.create(
            new CreateSchoolRequest("BAD CODE", "Spaces", SchoolColor.BLUE, null, null, null, null)));
        assertThrows(ConflictException.class, () -> service.create(
            new CreateSchoolRequest("alpha", "Other Name", SchoolColor.BLUE, null, null, null, null)));
        assertThrows(ConflictException.class, () -> service.create(
            new CreateSchoolRequest("GAMMA", "  álphà  institute ", SchoolColor.BLUE, null, null, null, null)));
    }

    @Test
    void refusesPublicMailProvidersInvalidDomainsOverlappingDomainsAndDomainsUsedByOtherSchools() {
        for (String provider : List.of("gmail.com", "@gmail", "yahoo.fr", "outlook.com", "hotmail.fr", "icloud.com")) {
            assertThrows(BusinessException.class, () -> service.create(
                new CreateSchoolRequest("GAMMA", "Gamma", SchoolColor.BLUE, provider, null, null, null)),
                "Should refuse " + provider);
        }
        for (String bad : List.of("@", "a", "-bad.edu", "bad-.edu", "bad..edu", "user@bad.edu", "has space.edu")) {
            assertThrows(BusinessException.class, () -> service.create(
                new CreateSchoolRequest("GAMMA", "Gamma", SchoolColor.BLUE, bad, null, null, null)),
                "Should refuse " + bad);
        }
        // Overlaps ALPHA ("alpha" covers any TLD)
        assertThrows(ConflictException.class, () -> service.create(
            new CreateSchoolRequest("GAMMA", "Gamma", SchoolColor.BLUE, "alpha.org", null, null, null)));
        // Overlaps BETA ("beta.edu")
        assertThrows(ConflictException.class, () -> service.create(
            new CreateSchoolRequest("GAMMA", "Gamma", SchoolColor.BLUE, "beta", null, null, null)));
        // Same base with different TLD does NOT overlap beta.edu
        SchoolResponse ok = service.create(
            new CreateSchoolRequest("GAMMA", "Gamma", SchoolColor.BLUE, "beta.cm", null, null, null));
        assertEquals("beta.cm", ok.domaineEmail());

        // Already used by an account of another school
        List<Object[]> usedEmails = new ArrayList<>();
        usedEmails.add(new Object[] {"prof@external.org", "BETA"});
        when(users.findSingleSchoolEmailsOutside(isNull())).thenReturn(usedEmails);
        assertThrows(ConflictException.class, () -> service.create(
            new CreateSchoolRequest("DELTA", "Delta", SchoolColor.PLUM, "external.org", null, null, null)));
    }

    @Test
    void refusesInvalidContacts() {
        assertThrows(BusinessException.class, () -> service.create(
            new CreateSchoolRequest("GAMMA", "Gamma", SchoolColor.BLUE, null, "not-an-email", null, null)));
        assertThrows(BusinessException.class, () -> service.create(
            new CreateSchoolRequest("GAMMA", "Gamma", SchoolColor.BLUE, null, null, "abc-phone", null)));
        assertThrows(BusinessException.class, () -> service.create(
            new CreateSchoolRequest("GAMMA", "Gamma", SchoolColor.BLUE, null, null, "---", null)));
        assertThrows(BusinessException.class, () -> service.create(
            new CreateSchoolRequest("GAMMA", "Gamma", SchoolColor.BLUE, null, null, null, "x".repeat(201))));
    }

    @Test
    void editsSchoolAndLogsOnlyWhenSomethingChanged() {
        SchoolResponse updated = service.update(1L, new UpdateSchoolRequest(
            "ALPHA2", "Alpha Updated", SchoolColor.ORANGE, "alpha-new.org", "info@alpha.org", "+237 600000000", "Yaoundé"));

        assertEquals("ALPHA2", updated.code());
        assertEquals("Alpha Updated", updated.libelle());
        assertEquals(SchoolColor.ORANGE, updated.couleur());
        assertEquals("alpha-new.org", updated.domaineEmail());
        verify(audit).logInSchool(eq(1L), eq("Ecole"), eq(1L), eq("UPDATE"), any(), any(), isNull());
    }

    @Test
    void deactivatesAndReactivatesSchoolButProtectsTheLastActiveOne() {
        SchoolResponse deactivated = service.setActive(2L, false);
        assertFalse(deactivated.actif());
        verify(audit).logInSchool(eq(2L), eq("Ecole"), eq(2L), eq("DEACTIVATE"), any(), any(), isNull());

        when(schools.countByActifTrue()).thenReturn(1L);
        assertThrows(BusinessException.class, () -> service.setActive(1L, false));
        assertTrue(alpha.isActif());

        SchoolResponse reactivated = service.setActive(2L, true);
        assertTrue(reactivated.actif());
        verify(audit).logInSchool(eq(2L), eq("Ecole"), eq(2L), eq("ACTIVATE"), any(), any(), isNull());
    }

    private static Ecole school(Long id, String code, String libelle, SchoolColor color, String domain) {
        Ecole e = new Ecole(code, libelle);
        ReflectionTestUtils.setField(e, "id", id);
        e.setCouleur(color);
        e.setDomaineEmail(domain);
        return e;
    }
}
