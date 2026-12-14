package cm.saintjean.deliberation.reporting.service;

import cm.saintjean.deliberation.academic.dto.YearContentResponse;
import cm.saintjean.deliberation.academic.service.YearContentQuery;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Counts what an academic year holds (UC-04, read only). Reads the tables of the enrolment, mark and deliberation
 * modules directly: a read model, the way the statistics of this module will read them.
 */
@Component
public class JdbcYearContentQuery implements YearContentQuery {

    private static final String COUNTS = """
        SELECT (SELECT count(*) FROM inscription_annuelle ia WHERE ia.annee_academique_id = ?),
               (SELECT count(DISTINCT ia.classe_id) FROM inscription_annuelle ia WHERE ia.annee_academique_id = ?),
               (SELECT count(*) FROM enseignement e JOIN semestre s ON s.id = e.semestre_id
                 WHERE s.annee_academique_id = ?),
               (SELECT count(*) FROM note n
                  JOIN inscrit i      ON i.id = n.inscrit_id
                  JOIN enseignement e ON e.id = i.enseignement_id
                  JOIN semestre s     ON s.id = e.semestre_id
                 WHERE s.annee_academique_id = ? AND n.est_courante)
        """;

    private static final String DELIBERATIONS = """
        SELECT statut, count(*) FROM deliberation WHERE annee_academique_id = ? GROUP BY statut ORDER BY statut
        """;

    private static final String REPEATERS = """
        SELECT count(*) FROM inscription_annuelle WHERE annee_academique_id = ? AND redoublant
        """;

    /** Enrolments by school, through the class of the enrolment and its cycle. */
    private static final String BY_SCHOOL = """
        SELECT ec.code, count(*) FROM inscription_annuelle ia
          JOIN classe c ON c.id = ia.classe_id
          JOIN cycle cy ON cy.id = c.cycle_id
          JOIN ecole ec ON ec.id = cy.ecole_id
         WHERE ia.annee_academique_id = ?
         GROUP BY ec.code ORDER BY ec.code
        """;

    private static final String BY_LEVEL = """
        SELECT niveau, count(*) FROM inscription_annuelle WHERE annee_academique_id = ? GROUP BY niveau ORDER BY niveau
        """;

    private final JdbcTemplate jdbc;

    public JdbcYearContentQuery(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional(readOnly = true)
    public YearContentResponse contentOf(Long id) {
        long[] counts = jdbc.queryForObject(COUNTS,
            (rs, row) -> new long[] {rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4)}, id, id, id, id);
        Map<String, Long> deliberations = new LinkedHashMap<>();
        jdbc.query(DELIBERATIONS, rs -> {
            deliberations.put(rs.getString(1), rs.getLong(2));
        }, id);
        Long repeaters = jdbc.queryForObject(REPEATERS, Long.class, id);
        Map<String, Long> bySchool = new LinkedHashMap<>();
        jdbc.query(BY_SCHOOL, rs -> {
            bySchool.put(rs.getString(1), rs.getLong(2));
        }, id);
        Map<Integer, Long> byLevel = new LinkedHashMap<>();
        jdbc.query(BY_LEVEL, rs -> {
            byLevel.put(rs.getInt(1), rs.getLong(2));
        }, id);
        return new YearContentResponse(counts[0], counts[1], counts[2], counts[3], deliberations,
            repeaters == null ? 0 : repeaters, bySchool, byLevel);
    }
}
