package cm.saintjean.deliberation.academic.dto;

import jakarta.validation.constraints.NotBlank;

/** Request to upload or replace a school's logo as a base64 data URL (PB-64). */
public record UpdateSchoolLogoRequest(
    @NotBlank(message = "logo is required")
    String logo) {
}
