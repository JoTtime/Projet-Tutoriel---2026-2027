package cm.saintjean.deliberation.deliberation.service;

import cm.saintjean.deliberation.academic.service.OpenDeliberationsCheck;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Lists the deliberations of a year that are not closed, for the closing of the year (UC-04).
 * Reads the table directly until the deliberation module has its entities (sprint 3), which will replace this query.
 */
@Component
public class JdbcOpenDeliberationsCheck implements OpenDeliberationsCheck {

    private static final String QUERY = """
        SELECT f.libelle, c.code, d.niveau, d.statut
          FROM deliberation d
          JOIN filiere f ON f.id = d.filiere_id
          JOIN cycle   c ON c.id = d.cycle_id
         WHERE d.annee_academique_id = ?
           AND d.statut NOT IN ('CLOTUREE', 'ARCHIVEE')
         ORDER BY f.libelle, c.code, d.niveau
        """;

    private static final String MISSING_QUERY = """
        SELECT c.libelle, count(i.id)
          FROM inscription_annuelle i
          JOIN classe c ON c.id = i.classe_id
         WHERE i.annee_academique_id = ?
           AND NOT EXISTS (SELECT 1 FROM deliberation d
                            WHERE d.annee_academique_id = i.annee_academique_id
                              AND d.classe_id = c.id
                              AND d.statut IN ('CLOTUREE', 'ARCHIVEE'))
         GROUP BY c.id, c.libelle
         ORDER BY c.libelle
        """;

    private final JdbcTemplate jdbc;

    public JdbcOpenDeliberationsCheck(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<String> unclosedDeliberations(Long anneeAcademiqueId) {
        return jdbc.query(QUERY, (rs, row) -> rs.getString(1) + " · " + rs.getString(2) + " · level " + rs.getInt(3)
            + " · " + rs.getString(4), anneeAcademiqueId);
    }

    @Override
    public List<String> classesWithoutClosedDeliberation(Long anneeAcademiqueId) {
        return jdbc.query(MISSING_QUERY, (rs, row) -> rs.getString(1) + " (" + rs.getInt(2) + " student(s))",
            anneeAcademiqueId);
    }
}
