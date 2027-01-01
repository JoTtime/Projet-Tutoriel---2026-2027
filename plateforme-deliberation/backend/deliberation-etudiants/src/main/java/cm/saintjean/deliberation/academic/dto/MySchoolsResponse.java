package cm.saintjean.deliberation.academic.dto;

import cm.saintjean.deliberation.academic.entity.SchoolColor;
import java.util.List;

/** The schools of the signed-in account, used by the top bar, theme and logo (PB-64). */
public record MySchoolsResponse(
    boolean everySchool,
    List<MySchoolItem> schools) {

    public record MySchoolItem(
        Long id,
        String code,
        String libelle,
        boolean actif,
        SchoolColor couleur,
        String logo) {
    }
}
