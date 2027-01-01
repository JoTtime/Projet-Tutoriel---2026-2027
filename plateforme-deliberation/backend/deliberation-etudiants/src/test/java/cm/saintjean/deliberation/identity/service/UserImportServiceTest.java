package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.identity.dto.ImportReport;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.RoleRepository;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

/** Import of existing users from CSV and Excel: columns, e-mail as login, schools, row errors, dry run. */
class UserImportServiceTest {

    private UtilisateurRepository users;
    private UserImportService service;
    private CredentialMailService mail;
    private AdminScope scope;

    @BeforeEach
    void setUp() {
        users = mock(UtilisateurRepository.class);
        when(users.save(any(Utilisateur.class))).thenAnswer(call -> call.getArgument(0));

        RoleRepository roles = mock(RoleRepository.class);
        // Build the role mocks first: stubbing a mock inside thenReturn(...) is an unfinished stubbing.
        List<Role> allRoles = List.of(role("JURY", "Membre du jury"), role("ADMIN", "Administrateur", "MANAGE_USERS"),
            role("GESTIONNAIRE", "Gestionnaire académique"));
        when(roles.findAll()).thenReturn(allRoles);

        Ecole sji = ecole("SJI", "Saint Jean Ingénieur");
        Ecole sjm = ecole("SJM", "Saint Jean School Of Management");
        EcoleRepository ecoles = mock(EcoleRepository.class);
        when(ecoles.findAll()).thenReturn(List.of(sji, sjm));

        scope = mock(AdminScope.class);
        when(scope.schools()).thenReturn(Set.of(sji, sjm));

        mail = mock(CredentialMailService.class);
        when(mail.sendWelcome(any(Utilisateur.class), any(String.class))).thenReturn(true);

        service = new UserImportService(users, roles, ecoles, new BCryptPasswordEncoder(4),
            mock(AuditService.class), new UserMapper(), mail, scope);
    }

    @Test
    void csvWithEmailAsLoginCreatesTheAccountsWithRolesAndSchools() {
        String csv = "nom;prenom;email;roles;ecoles\n"
            + "Fotso;Samuel;s.fotso@saintjean.cm;JURY;SJI\n"
            + "Mballa;Carine;c.mballa@saintjean.cm;GESTIONNAIRE;SJM\n";
        ImportReport report = service.importUsers(file("users.csv", csv.getBytes(StandardCharsets.UTF_8)), false);

        assertEquals(2, report.createdCount());
        assertEquals(0, report.rejectedCount());
        assertEquals("s.fotso@saintjean.cm", report.created().get(0).login());
        assertTrue(report.created().get(0).emailSent());
        assertEquals(List.of("GESTIONNAIRE"), report.created().get(1).roles());
        assertEquals(List.of("SJM"), report.created().get(1).ecoles());
    }

    @Test
    void excelFileWithTheWebTemplateHeadersIsAccepted() throws Exception {
        byte[] xlsx = workbook(
            List.of("First name", "Last name", "E-mail", "Roles", "Schools"),
            List.of("Joseph", "Abena", "j.abena@saintjean.cm", "JURY", "SJI"),
            List.of("Brice", "Nanga", "b.nanga@saintjean.cm", "GESTIONNAIRE", "SJM"));
        ImportReport report = service.importUsers(file("users.xlsx", xlsx), false);

        assertEquals(2, report.createdCount());
        assertEquals("b.nanga@saintjean.cm", report.created().get(1).login());
    }

    @Test
    void dryRunReportsEverythingAndSavesNothing() {
        String csv = "nom;prenom;email;roles;ecoles\nFotso;Samuel;s.fotso@saintjean.cm;JURY;SJI\n";
        ImportReport report = service.importUsers(file("users.csv", csv.getBytes(StandardCharsets.UTF_8)), true);

        assertTrue(report.dryRun());
        assertEquals(1, report.validRows());
        assertEquals(0, report.createdCount());
        assertEquals(1, report.created().size());
        assertEquals(List.of("SJI"), report.created().get(0).ecoles());
        verify(users, never()).save(any());
    }

    @Test
    void badRowsAreRejectedWithTheirReasonAndGoodRowsAreStillImported() {
        when(users.existsByEmailIgnoreCase("taken@saintjean.cm")).thenReturn(true);
        String csv = "nom;prenom;email;roles;ecoles\n"
            + "Fotso;Samuel;s.fotso@saintjean.cm;JURY;SJI\n"
            + "Taken;Anna;taken@saintjean.cm;JURY;SJI\n"
            + "Role;Bad;bad.role@saintjean.cm;DOYEN;SJI\n"
            + "School;Bad;bad.school@saintjean.cm;JURY;\n"
            + "Both;Bad;both@saintjean.cm;JURY;SJI|SJM\n"
            + "Mail;Bad;not-an-email;JURY;SJM\n";
        ImportReport report = service.importUsers(file("users.csv", csv.getBytes(StandardCharsets.UTF_8)), false);

        assertEquals(1, report.createdCount());   // only Fotso: a user belongs to exactly one school
        assertEquals(5, report.rejectedCount());
        List<String> all = report.errors().stream().flatMap(e -> e.messages().stream()).toList();
        assertTrue(all.stream().anyMatch(m -> m.contains("already exists")));
        assertTrue(all.stream().anyMatch(m -> m.contains("unknown role 'DOYEN'")));
        assertTrue(all.stream().anyMatch(m -> m.contains("a school is required")));
        assertTrue(all.stream().anyMatch(m -> m.contains("exactly one school")));
        assertTrue(all.stream().anyMatch(m -> m.contains("is not valid")));
    }

    @Test
    void explicitLoginIsKeptAndAPasswordColumnIsIgnored() {
        String csv = "login;nom;prenom;email;roles;ecoles;mot_de_passe\n"
            + "j.dupont;Dupont;Jean;j.dupont@saintjean.cm;JURY;SJI;Secret@2026\n";
        ImportReport report = service.importUsers(file("users.csv", csv.getBytes(StandardCharsets.UTF_8)), false);

        assertEquals(1, report.createdCount());
        assertEquals("j.dupont", report.created().get(0).login());
        // the password of the file is never used: the account gets a random temporary password, e-mailed only
        ArgumentCaptor<String> sent = ArgumentCaptor.forClass(String.class);
        verify(mail).sendWelcome(any(Utilisateur.class), sent.capture());
        assertNotEquals("Secret@2026", sent.getValue());
        assertTrue(PasswordPolicy.violations(sent.getValue()).isEmpty());
    }

    @Test
    void everyAccountGetsItsOwnRandomPassword() {
        String csv = "nom;prenom;email;roles;ecoles\n"
            + "A;A;a@saintjean.cm;JURY;SJI\n"
            + "B;B;b@saintjean.cm;JURY;SJI\n";
        service.importUsers(file("users.csv", csv.getBytes(StandardCharsets.UTF_8)), false);

        ArgumentCaptor<String> sent = ArgumentCaptor.forClass(String.class);
        verify(mail, times(2)).sendWelcome(any(Utilisateur.class), sent.capture());
        assertNotEquals(sent.getAllValues().get(0), sent.getAllValues().get(1));
    }

    @Test
    void rowWithTwoRolesIsRejected() {
        String csv = "nom;prenom;email;roles;ecoles\nA;A;a@saintjean.cm;JURY|GESTIONNAIRE;SJI\n";
        ImportReport report = service.importUsers(file("users.csv", csv.getBytes(StandardCharsets.UTF_8)), true);

        assertEquals(0, report.validRows());
        assertTrue(report.errors().get(0).messages().stream().anyMatch(m -> m.contains("exactly one role")));
    }

    @Test
    void rowWithoutEmailIsRejected() {
        String csv = "nom;prenom;email;roles;ecoles\nA;A;;JURY;SJI\n";
        ImportReport report = service.importUsers(file("users.csv", csv.getBytes(StandardCharsets.UTF_8)), true);

        assertEquals(0, report.validRows());
        assertTrue(report.errors().get(0).messages().stream().anyMatch(m -> m.contains("email is required")));
    }

    @Test
    void schoolOutsideTheAdministratorsAffiliationsIsRejected() {
        Ecole sji = ecole("SJI", "Saint Jean Ingénieur");
        when(scope.schools()).thenReturn(Set.of(sji));
        String csv = "nom;prenom;email;roles;ecoles\n"
            + "A;A;a@saintjean.cm;JURY;SJI\n"
            + "B;B;b@saintjean.cm;JURY;SJM\n";
        ImportReport report = service.importUsers(file("users.csv", csv.getBytes(StandardCharsets.UTF_8)), true);

        assertEquals(1, report.validRows());
        assertEquals(1, report.rejectedCount());
        assertTrue(report.errors().get(0).messages().stream().anyMatch(m -> m.contains("outside your affiliations")));
    }

    @Test
    void theAdministratorRoleCannotBeGivenByImport() {
        String csv = "nom;prenom;email;roles;ecoles\n"
            + "A;A;a@saintjean.cm;JURY;SJI\n"
            + "B;B;b@saintjean.cm;ADMIN;SJI\n"
            + "C;C;c@saintjean.cm;Administrateur;SJM\n";
        ImportReport report = service.importUsers(file("users.csv", csv.getBytes(StandardCharsets.UTF_8)), true);

        assertEquals(1, report.validRows());
        assertEquals(2, report.rejectedCount());
        assertTrue(report.errors().stream().allMatch(e -> e.messages().stream().anyMatch(m -> m.contains("single administrator"))));
    }

    @Test
    void theExampleFileOnlyShowsRolesThatCanBeImported() {
        String csv = service.template();
        assertTrue(csv.contains(";JURY;") && csv.contains(";GESTIONNAIRE;"));
        ImportReport report = service.importUsers(file("template.csv", csv.getBytes(StandardCharsets.UTF_8)), true);
        assertEquals(2, report.validRows());
        assertEquals(0, report.rejectedCount());
    }

    @Test
    void duplicatesInsideTheSameFileAreRejected() {
        String csv = "nom;prenom;email;roles;ecoles\n"
            + "A;A;same@saintjean.cm;JURY;SJI\n"
            + "B;B;same@saintjean.cm;JURY;SJI\n";
        ImportReport report = service.importUsers(file("users.csv", csv.getBytes(StandardCharsets.UTF_8)), true);

        assertEquals(1, report.validRows());
        assertEquals(1, report.rejectedCount());
    }

    @Test
    void missingSchoolsColumnIsExplained() {
        String csv = "nom;prenom;email;roles\nA;A;a@saintjean.cm;JURY\n";
        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.importUsers(file("users.csv", csv.getBytes(StandardCharsets.UTF_8)), true));
        assertTrue(ex.getMessage().contains("ecoles"));
    }

    @Test
    void fileWithoutEmailColumnIsRejected() {
        String csv = "nom;prenom;roles;ecoles\nA;A;JURY;SJI\n";
        BusinessException ex = assertThrows(BusinessException.class,
            () -> service.importUsers(file("users.csv", csv.getBytes(StandardCharsets.UTF_8)), true));
        assertTrue(ex.getMessage().contains("Missing required column(s): email"));
    }

    @Test
    void deactivatedSchoolRowIsRejectedOnImport() {
        Ecole inactive = ecole("OLD", "Old School");
        when(inactive.isActif()).thenReturn(false);
        EcoleRepository ecolesRepo = mock(EcoleRepository.class);
        when(ecolesRepo.findAll()).thenReturn(List.of(inactive));
        AdminScope localScope = mock(AdminScope.class);
        when(localScope.schools()).thenReturn(Set.of(inactive));
        RoleRepository rolesRepo = mock(RoleRepository.class);
        Role juryRole = role("JURY", "Membre du jury");
        when(rolesRepo.findAll()).thenReturn(List.of(juryRole));
        UserImportService svc = new UserImportService(users, rolesRepo, ecolesRepo, new BCryptPasswordEncoder(4),
            mock(AuditService.class), new UserMapper(), mail, localScope);

        String csv = "nom;prenom;email;roles;ecoles\nFotso;Samuel;s.fotso@other.cm;JURY;OLD\n";
        ImportReport report = svc.importUsers(file("users.csv", csv.getBytes(StandardCharsets.UTF_8)), false);
        assertEquals(0, report.createdCount());
        assertEquals(1, report.rejectedCount());
        assertTrue(report.errors().get(0).messages().stream().anyMatch(r -> r.contains("deactivated")));
    }

    // ------------------------------------------------------------------ helpers

    private static MockMultipartFile file(String name, byte[] content) {
        return new MockMultipartFile("file", name, "application/octet-stream", content);
    }

    private static Role role(String code, String label, String... permissions) {
        Role role = mock(Role.class);
        when(role.getPermissions()).thenReturn(Set.of(permissions));
        when(role.getCode()).thenReturn(code);
        when(role.getLibelle()).thenReturn(label);
        when(role.isActif()).thenReturn(true);
        return role;
    }

    private static Ecole ecole(String code, String label) {
        Ecole ecole = mock(Ecole.class);
        when(ecole.getCode()).thenReturn(code);
        when(ecole.getLibelle()).thenReturn(label);
        when(ecole.isActif()).thenReturn(true);
        return ecole;
    }

    @SafeVarargs
    private static byte[] workbook(List<String> header, List<String>... rows) throws Exception {
        try (XSSFWorkbook workbook = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet("Users");
            fill(sheet.createRow(0), header);
            for (int i = 0; i < rows.length; i++) {
                fill(sheet.createRow(i + 1), rows[i]);
            }
            workbook.write(out);
            return out.toByteArray();
        }
    }

    private static void fill(Row row, List<String> values) {
        for (int c = 0; c < values.size(); c++) {
            row.createCell(c).setCellValue(values.get(c));
        }
    }
}
