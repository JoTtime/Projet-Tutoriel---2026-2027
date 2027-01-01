package cm.saintjean.deliberation.academic.controller;

import cm.saintjean.deliberation.academic.dto.CreateSchoolRequest;
import cm.saintjean.deliberation.academic.dto.SchoolResponse;
import cm.saintjean.deliberation.academic.dto.UpdateSchoolLogoRequest;
import cm.saintjean.deliberation.academic.dto.UpdateSchoolRequest;
import cm.saintjean.deliberation.academic.service.SchoolService;
import cm.saintjean.deliberation.identity.dto.UpdateStatusRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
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
import org.springframework.web.bind.annotation.RestController;

/** Schools managed as data from the application (PB-64). There is no operation that deletes a school. */
@RestController
@RequestMapping("/api/v1/schools")
@PreAuthorize("@access.can('MANAGE_SCHOOLS')")
@Tag(name = "Schools", description = "Create, configure and deactivate schools")
public class SchoolController {

    private final SchoolService schoolService;

    public SchoolController(SchoolService schoolService) {
        this.schoolService = schoolService;
    }

    @Operation(summary = "List the schools of the signed-in account, with settings, logo and counts")
    @GetMapping
    public List<SchoolResponse> list() {
        return schoolService.list();
    }

    @Operation(summary = "Create a school",
        description = "Only someone who manages every school may create one.")
    @PostMapping
    public ResponseEntity<SchoolResponse> create(@Valid @RequestBody CreateSchoolRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(schoolService.create(request));
    }

    @Operation(summary = "Edit the settings and contacts of a school")
    @PutMapping("/{id}")
    public SchoolResponse update(@PathVariable Long id, @Valid @RequestBody UpdateSchoolRequest request) {
        return schoolService.update(id, request);
    }

    @Operation(summary = "Activate or deactivate a school",
        description = "A deactivated school keeps all its data, but its members can no longer sign in. "
            + "The last active school cannot be deactivated.")
    @PatchMapping("/{id}/status")
    public SchoolResponse updateStatus(@PathVariable Long id, @Valid @RequestBody UpdateStatusRequest request) {
        return schoolService.setActive(id, request.actif());
    }

    @Operation(summary = "Upload or replace the logo of a school",
        description = "Accepts PNG, JPEG or WebP up to 200 KB (verified from file bytes; SVG is refused).")
    @PutMapping("/{id}/logo")
    public SchoolResponse updateLogo(@PathVariable Long id, @Valid @RequestBody UpdateSchoolLogoRequest request) {
        return schoolService.updateLogo(id, request);
    }

    @Operation(summary = "Remove the logo of a school")
    @DeleteMapping("/{id}/logo")
    public ResponseEntity<Void> deleteLogo(@PathVariable Long id) {
        schoolService.deleteLogo(id);
        return ResponseEntity.noContent().build();
    }
}
