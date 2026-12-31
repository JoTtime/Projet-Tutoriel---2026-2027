package cm.saintjean.deliberation.academic.service;

import java.util.List;

/**
 * Port of module M2, implemented by the deliberation module (M4), which depends on M2 and not the reverse.
 * A year cannot be closed while one of its deliberations is not closed (UC-04).
 */
public interface OpenDeliberationsCheck {

    /** One readable line per deliberation of the year that is not closed yet; empty when there is none. */
    List<String> unclosedDeliberations(Long anneeAcademiqueId);

    /**
     * One readable line per class that has enrolled students in the year but no closed deliberation
     * (never deliberated, or still in progress); empty when every class has deliberated.
     */
    default List<String> classesWithoutClosedDeliberation(Long anneeAcademiqueId) {
        return List.of();
    }
}
