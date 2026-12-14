package cm.saintjean.deliberation.academic.service;

import cm.saintjean.deliberation.academic.dto.YearContentResponse;

/**
 * Port of module M2, implemented by the reporting module, which reads the other modules and depends on M2.
 * Counts what a year holds, so that the Administrator sees what a closed or archived year keeps read only.
 */
public interface YearContentQuery {

    YearContentResponse contentOf(Long anneeAcademiqueId);
}
