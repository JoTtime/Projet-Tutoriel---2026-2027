package cm.saintjean.deliberation.audit.service;

import cm.saintjean.deliberation.audit.dto.AuditEntryResponse;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reads the audit log (read only, the log is never changed). Gives the history of some objects, the newest first,
 * with the name of the author and the values that changed.
 */
@Service
public class AuditQueryService {

    private static final String QUERY = """
        SELECT a.id, a.cree_le, a.entite, a.entite_id, a.action, a.motif,
               a.ancienne_valeur::text, a.nouvelle_valeur::text,
               u.prenom, u.nom, u.login
          FROM audit_log a
          LEFT JOIN utilisateur u ON u.id = a.utilisateur_id
         WHERE a.entite = ? AND a.entite_id = ANY (?)
        """;

    private static final TypeReference<Map<String, Object>> MAP = new TypeReference<>() { };

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public AuditQueryService(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /** History of the given objects (entity name to ids), all together, the newest first. */
    @Transactional(readOnly = true)
    public List<AuditEntryResponse> history(Map<String, ? extends Collection<Long>> objects) {
        List<AuditEntryResponse> lines = new ArrayList<>();
        objects.forEach((entite, ids) -> {
            if (ids.isEmpty()) {
                return;
            }
            lines.addAll(jdbc.query(con -> {
                var statement = con.prepareStatement(QUERY);
                statement.setString(1, entite);
                statement.setArray(2, con.createArrayOf("bigint", ids.toArray()));
                return statement;
            }, (rs, row) -> {
                Timestamp at = rs.getTimestamp(2);
                return new AuditEntryResponse(
                    rs.getLong(1),
                    at == null ? null : at.toInstant(),
                    rs.getString(3),
                    rs.getObject(4) == null ? null : rs.getLong(4),
                    rs.getString(5),
                    author(rs.getString(9), rs.getString(10), rs.getString(11)),
                    rs.getString(6),
                    changes(read(rs.getString(7)), read(rs.getString(8))));
            }));
        });
        lines.sort(Comparator.comparing(AuditEntryResponse::date, Comparator.nullsLast(Comparator.reverseOrder()))
            .thenComparing(AuditEntryResponse::id, Comparator.reverseOrder()));
        return lines;
    }

    /**
     * Values that differ between the two snapshots, in the order of the snapshot. Only plain values are compared
     * (a nested list, such as the semesters stored with a year, has its own lines). Empty when a snapshot is missing.
     */
    static List<AuditEntryResponse.Change> changes(Map<String, Object> before, Map<String, Object> after) {
        if (before == null || after == null) {
            return List.of();
        }
        Set<String> keys = new LinkedHashSet<>(before.keySet());
        keys.addAll(after.keySet());
        List<AuditEntryResponse.Change> changes = new ArrayList<>();
        for (String key : keys) {
            Object old = before.get(key);
            Object now = after.get(key);
            if (isNested(old) || isNested(now) || Objects.equals(text(old), text(now))) {
                continue;
            }
            changes.add(new AuditEntryResponse.Change(key, text(old), text(now)));
        }
        return Collections.unmodifiableList(changes);
    }

    private Map<String, Object> read(String value) {
        if (value == null) {
            return null;
        }
        try {
            return json.readValue(value, MAP);
        } catch (Exception e) {
            return null;
        }
    }

    private static boolean isNested(Object value) {
        return value instanceof Collection<?> || value instanceof Map<?, ?>;
    }

    private static String text(Object value) {
        return value == null ? null : value.toString();
    }

    private static String author(String prenom, String nom, String login) {
        String name = ((prenom == null ? "" : prenom) + " " + (nom == null ? "" : nom)).trim();
        return name.isEmpty() ? login : name;
    }
}
