package cm.saintjean.deliberation.academic.dto;

import java.util.Map;

/**
 * What an academic year holds, counted in the database: the enrolments of the year, the classes they belong to,
 * the courses offered in its two semesters, the current marks of those courses, and its deliberations by status.
 * The enrolments are also split by school (SJI, SJM) and by level, with the number of repeaters.
 */
public record YearContentResponse(
    long inscriptions,
    long classes,
    long enseignements,
    long notes,
    Map<String, Long> deliberations,
    long redoublants,
    Map<String, Long> parEcole,
    Map<Integer, Long> parNiveau) {
}
