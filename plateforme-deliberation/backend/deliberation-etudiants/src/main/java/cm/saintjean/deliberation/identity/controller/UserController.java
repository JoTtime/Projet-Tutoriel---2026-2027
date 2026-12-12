package cm.saintjean.deliberation.identity.controller;

import cm.saintjean.deliberation.identity.dto.CreateUserRequest;
import cm.saintjean.deliberation.identity.dto.ImportReport;
import cm.saintjean.deliberation.identity.dto.PageResponse;
import cm.saintjean.deliberation.identity.dto.TemporaryPasswordResponse;
import cm.saintjean.deliberation.identity.dto.UpdateStatusRequest;
import cm.saintjean.deliberation.identity.dto.UpdateUserRequest;
import cm.saintjean.deliberation.identity.dto.UserCreatedResponse;
import cm.saintjean.deliberation.identity.dto.UserResponse;
import cm.saintjean.deliberation.identity.service.UserImportService;
import cm.saintjean.deliberation.identity.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * User management. Every endpoint needs the permission MANAGE_USERS (Table 7: the Administrator, 403 for the
 * others) and only reaches the accounts of the schools of the administrator.
 */
@RestController
@RequestMapping("/api/v1/users")
@PreAuthorize("hasAuthority('MANAGE_USERS')")
@Tag(name = "Users (administrator)")
public class UserController {

    private static final Set<String> SORTABLE = Set.of("login", "nom", "prenom", "email", "creeLe");

    /** Same headers and examples as the template of the web app (assets/templates): one template, one language. */
    private static final String TEMPLATE = "First name;Last name;E-mail;Roles;Schools\n"
        + "Joseph;Abena;j.abena@saintjean.cm;JURY;SJI\n"
        + "Esther;Mvondo;e.mvondo@saintjean.cm;GESTIONNAIRE;SJM\n"
        + "Brice;Nanga;b.nanga@saintjean.cm;JURY, PRESIDENT;SJI\n";

    private final UserService userService;
    private final UserImportService importService;

    public UserController(UserService userService, UserImportService importService) {
        this.userService = userService;
        this.importService = importService;
    }

    @Operation(summary = "List users",
        description = "Filters: q (login, nom, prenom or email contains), role (ADMIN, JURY...), actif (true/false), jamais (true: never signed in), ecole (SJI, SJM: one of your own schools). "
            + "Paging: page (from 0), size (max 100). Sorting: sortBy (login, nom, prenom, email, creeLe), direction (asc, desc).")
    @GetMapping
    public PageResponse<UserResponse> list(
        @RequestParam(required = false) String q,
        @RequestParam(required = false) String role,
        @RequestParam(required = false) Boolean actif,
        @RequestParam(required = false) Boolean jamais,
        @RequestParam(required = false) String ecole,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size,
        @RequestParam(defaultValue = "login") String sortBy,
        @RequestParam(defaultValue = "asc") String direction) {
        String property = SORTABLE.contains(sortBy) ? sortBy : "login";
        Sort sort = "desc".equalsIgnoreCase(direction) ? Sort.by(property).descending() : Sort.by(property).ascending();
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100), sort);
        return userService.search(q, role, actif, jamais, ecole, pageable);
    }

    @Operation(summary = "Get one user")
    @GetMapping("/{id}")
    public UserResponse get(@PathVariable Long id) {
        return userService.get(id);
    }

    @Operation(summary = "Create a user",
        description = "The e-mail is required and is the login. The account gets a random temporary password, sent to "
            + "the user by e-mail only and never returned (emailSent). If the e-mail fails, emailSent is false: correct the "
            + "address if needed and use reset-password to send a new one.")
    @PostMapping
    public ResponseEntity<UserCreatedResponse> create(@Valid @RequestBody CreateUserRequest request) {
        UserCreatedResponse created = userService.create(request);
        return ResponseEntity.created(URI.create("/api/v1/users/" + created.user().id())).body(created);
    }

    @Operation(summary = "Update a user (nom, prenom, email, roles, schools among your own)")
    @PutMapping("/{id}")
    public UserResponse update(@PathVariable Long id, @Valid @RequestBody UpdateUserRequest request) {
        return userService.update(id, request);
    }

    @Operation(summary = "Activate or deactivate an account")
    @PatchMapping("/{id}/status")
    public UserResponse updateStatus(@PathVariable Long id, @Valid @RequestBody UpdateStatusRequest request) {
        return userService.setActive(id, request.actif());
    }

    @Operation(summary = "Reset a password",
        description = "Gives the account a new random temporary password, e-mailed to the user and never returned. "
            + "Closes the sessions of the user, who must change the password at the next login.")
    @PostMapping("/{id}/reset-password")
    public TemporaryPasswordResponse resetPassword(@PathVariable Long id) {
        return userService.resetPassword(id);
    }

    @Operation(summary = "Delete a user",
        description = "Only possible when nothing refers to the account yet. Otherwise deactivate it (409).")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        userService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Import existing users from a CSV or Excel file",
        description = "multipart/form-data with the file in the field 'file'. Use dryRun=true to check the file without saving. "
            + "Columns: First name, Last name, E-mail, Roles, Schools (all required; French headers nom, prenom, email, roles, "
            + "ecoles are accepted too). One role and one school per row (a row with several is rejected). Passwords are never read "
            + "from the file: each account receives a random temporary password by e-mail.")
    @PostMapping(value = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ImportReport importUsers(@RequestParam("file") MultipartFile file,
                                    @RequestParam(defaultValue = "false") boolean dryRun) {
        return importService.importUsers(file, dryRun);
    }

    @Operation(summary = "Download the CSV template for the import")
    @GetMapping("/import/template")
    public ResponseEntity<byte[]> template() {
        // The BOM lets Excel open the accents correctly.
        byte[] content = ("\uFEFF" + TEMPLATE).getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION,
                ContentDisposition.attachment().filename("users-template.csv").build().toString())
            .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
            .body(content);
    }
}
