package cm.saintjean.deliberation.identity.controller;

import cm.saintjean.deliberation.academic.dto.MySchoolsResponse;
import cm.saintjean.deliberation.academic.service.SchoolService;
import cm.saintjean.deliberation.identity.dto.ChangePasswordRequest;
import cm.saintjean.deliberation.identity.dto.PasswordChangedResponse;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.security.JwtAuthenticationFilter;
import org.springframework.web.bind.annotation.RequestAttribute;
import cm.saintjean.deliberation.identity.dto.DashboardResponse;
import cm.saintjean.deliberation.identity.dto.UpdateProfileRequest;
import cm.saintjean.deliberation.identity.dto.UserResponse;
import cm.saintjean.deliberation.identity.service.DashboardService;
import cm.saintjean.deliberation.identity.service.ProfileService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoints open to every authenticated user, whatever the role. */
@RestController
@RequestMapping("/api/v1")
@Tag(name = "My profile and dashboard")
public class ProfileController {

    private final ProfileService profileService;
    private final DashboardService dashboardService;
    private final SchoolService schoolService;

    public ProfileController(ProfileService profileService, DashboardService dashboardService,
                             SchoolService schoolService) {
        this.profileService = profileService;
        this.dashboardService = dashboardService;
        this.schoolService = schoolService;
    }

    @Operation(summary = "My profile")
    @GetMapping("/me")
    public UserResponse me() {
        return profileService.me();
    }

    @Operation(summary = "Update my own profile (nom and prenom only)",
        description = "The e-mail, roles and schools are managed by an administrator.")
    @PutMapping("/me")
    public UserResponse updateMe(@Valid @RequestBody UpdateProfileRequest request) {
        return profileService.updateMe(request);
    }

    @Operation(summary = "Change my password",
        description = "Revokes every token issued before and returns a new one for the current client. "
            + "The only call, with GET /me and logout, allowed while the account still has its temporary password.")
    @PutMapping("/me/password")
    public PasswordChangedResponse changePassword(
        @Valid @RequestBody ChangePasswordRequest request,
        @RequestAttribute(name = JwtAuthenticationFilter.CLIENT_ATTRIBUTE, required = false) ClientType client,
        @RequestAttribute(name = JwtAuthenticationFilter.SESSION_ATTRIBUTE, required = false) UUID sessionId) {
        return profileService.changePassword(request, client, sessionId);
    }

    @Operation(summary = "Dashboard of my main role",
        description = "Gives the landing route and menu of the main role on the current client, the workspaces of all the roles and, for administrators, the user figures of their own schools.")
    @GetMapping("/dashboard")
    public DashboardResponse dashboard(
        @RequestAttribute(name = JwtAuthenticationFilter.CLIENT_ATTRIBUTE, required = false) ClientType client) {
        return dashboardService.forCurrentUser(client);
    }

    @Operation(summary = "My schools",
        description = "The schools of the signed-in account, with their colour and logo, and whether the account manages every school.")
    @GetMapping("/me/schools")
    public MySchoolsResponse schools() {
        return schoolService.mySchools();
    }
}
