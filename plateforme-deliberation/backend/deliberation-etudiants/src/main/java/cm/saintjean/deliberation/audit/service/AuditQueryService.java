package cm.saintjean.deliberation.audit.service;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.audit.dto.AuditEntryResponse;
import cm.saintjean.deliberation.audit.dto.AuditLogRecordResponse;
import cm.saintjean.deliberation.audit.dto.AuditSummaryResponse;
import cm.saintjean.deliberation.audit.dto.AuditSummaryResponse.ActionCount;
import cm.saintjean.deliberation.exception.NotFoundException;
import cm.saintjean.deliberation.identity.dto.PageResponse;
import cm.saintjean.deliberation.identity.service.AdminScope;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Array;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reads the audit log (read only, the log is never changed).
 * Supports per-entity history (Academic Years, Deliberations) and the full searchable, school-scoped
 * audit journal, summary dashboard figures, and CSV export (PB-06).
 */
@Service
public class AuditQueryService {

    /** Sensitive or security-relevant actions highlighted for auditors. */
    static final Set<String> SENSITIVE_ACTIONS = Set.of(
        "SECURITY_VIOLATION",
        "ACCOUNT_LOCKED",
        "LOGIN_FAILED",
        "LOGIN_DISABLED",
        "LOGIN_WRONG_CLIENT",
        "DELETE",
        "DEACTIVATE",
        "PASSWORD_RESET",
        "REOPEN",
        "UPDATE_JURY",
        "DECISION_CHANGED",
        "MARK_CORRECTION");

    private static final int EXPORT_LIMIT = 5_000;
    private static final int ACTIVITY_DAYS = 30;

    private static final String HISTORY_QUERY = """
        SELECT a.id, a.cree_le, a.entite, a.entite_id, a.action, a.motif,
               a.ancienne_valeur::text, a.nouvelle_valeur::text,
               u.prenom, u.nom, u.login
          FROM audit_log a
          LEFT JOIN utilisateur u ON u.id = a.utilisateur_id
         WHERE a.entite = ? AND a.entite_id = ANY (?)
        """;

    private static final String SELECT_COLUMNS = """
        SELECT a.id, a.cree_le, a.entite, a.entite_id, a.action, a.motif,
               a.ancienne_valeur::text, a.nouvelle_valeur::text,
               a.adresse_ip, u.prenom, u.nom, u.login, e.code
          FROM audit_log a
          LEFT JOIN utilisateur u ON u.id = a.utilisateur_id
          LEFT JOIN ecole e ON e.id = a.ecole_id
        """;

    private static final TypeReference<Map<String, Object>> MAP = new TypeReference<>() { };

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final AdminScope scope;

    public AuditQueryService(JdbcTemplate jdbc, ObjectMapper json, AdminScope scope) {
        this.jdbc = jdbc;
        this.json = json;
        this.scope = scope;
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
                var statement = con.prepareStatement(HISTORY_QUERY);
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

    /** Paginated, filtered, school-scoped read of the audit journal (PB-06). */
    @Transactional(readOnly = true)
    public PageResponse<AuditLogRecordResponse> search(String q, String action, String entite, String ecole,
                                                       Instant from, Instant to, Boolean sensitiveOnly,
                                                       int page, int size) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        Optional<FilterClause> filter = buildFilter(q, action, entite, ecole, from, to, sensitiveOnly);
        if (filter.isEmpty()) {
            return new PageResponse<>(List.of(), safePage, safeSize, 0L, 0);
        }

        FilterClause clause = filter.get();
        String countSql = "SELECT COUNT(*) FROM audit_log a "
            + "LEFT JOIN utilisateur u ON u.id = a.utilisateur_id "
            + "LEFT JOIN ecole e ON e.id = a.ecole_id "
            + clause.whereSql();
        Long totalObj = jdbc.query(con -> prepare(con, countSql, clause.params()),
            rs -> rs.next() ? rs.getLong(1) : 0L);
        long total = totalObj == null ? 0L : totalObj;
        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / safeSize);

        String listSql = SELECT_COLUMNS + " " + clause.whereSql()
            + " ORDER BY a.cree_le DESC, a.id DESC LIMIT ? OFFSET ?";
        List<Object> listParams = new ArrayList<>(clause.params());
        listParams.add(safeSize);
        listParams.add((long) safePage * safeSize);

        List<AuditLogRecordResponse> rows = jdbc.query(con -> prepare(con, listSql, listParams),
            (rs, idx) -> mapRecord(rs));
        return new PageResponse<>(rows, safePage, safeSize, total, totalPages);
    }

    /** Single entry by id; returns 404 if missing or outside the caller's school scope. */
    @Transactional(readOnly = true)
    public AuditLogRecordResponse get(Long id) {
        Optional<FilterClause> base = buildScopeFilter(null);
        if (base.isEmpty()) {
            throw new NotFoundException("Audit entry " + id + " not found");
        }
        FilterClause clause = base.get().and("a.id = ?", id);
        String sql = SELECT_COLUMNS + " " + clause.whereSql();
        List<AuditLogRecordResponse> found = jdbc.query(con -> prepare(con, sql, clause.params()),
            (rs, idx) -> mapRecord(rs));
        if (found.isEmpty()) {
            throw new NotFoundException("Audit entry " + id + " not found");
        }
        return found.get(0);
    }

    /** Dashboard KPIs, 30-day activity, action breakdown, filter facets, and latest sensitive events. */
    @Transactional(readOnly = true)
    public AuditSummaryResponse summary(String ecole) {
        Optional<FilterClause> base = buildScopeFilter(ecole);
        if (base.isEmpty()) {
            return new AuditSummaryResponse(0, 0, 0, 0, 0,
                Collections.nCopies(ACTIVITY_DAYS, 0L), List.of(), List.of(), List.of(), List.of());
        }

        FilterClause clause = base.get();
        String joins = " FROM audit_log a LEFT JOIN ecole e ON e.id = a.ecole_id ";
        Instant sevenDaysAgo = Instant.now().minus(7, ChronoUnit.DAYS);
        Instant thirtyDaysAgo = LocalDate.now(ZoneOffset.UTC).minusDays(ACTIVITY_DAYS - 1L)
            .atStartOfDay().toInstant(ZoneOffset.UTC);
        String[] sensitiveArr = SENSITIVE_ACTIONS.toArray(String[]::new);

        String kpiSql = "SELECT COUNT(*), "
            + "COUNT(*) FILTER (WHERE a.cree_le >= ?), "
            + "COUNT(*) FILTER (WHERE a.action = ANY (?)), "
            + "COUNT(*) FILTER (WHERE a.action = 'SECURITY_VIOLATION'), "
            + "COUNT(DISTINCT a.utilisateur_id) FILTER (WHERE a.utilisateur_id IS NOT NULL) "
            + joins + clause.whereSql();
        List<Object> kpiParams = new ArrayList<>();
        kpiParams.add(Timestamp.from(sevenDaysAgo));
        kpiParams.add(new StringArrayParam(sensitiveArr));
        kpiParams.addAll(clause.params());

        long[] kpis = jdbc.query(con -> prepare(con, kpiSql, kpiParams), rs -> rs.next()
            ? new long[] {rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5)}
            : new long[] {0, 0, 0, 0, 0});
        if (kpis == null) {
            kpis = new long[] {0, 0, 0, 0, 0};
        }

        // 30-day per-day histogram (UTC calendar days, oldest first)
        FilterClause recent30 = clause.and("a.cree_le >= ?", Timestamp.from(thirtyDaysAgo));
        String perDaySql = "SELECT DATE(a.cree_le AT TIME ZONE 'UTC') AS day, COUNT(*) "
            + joins + recent30.whereSql() + " GROUP BY day ORDER BY day ASC";
        Map<LocalDate, Long> byDay = new HashMap<>();
        jdbc.query(con -> prepare(con, perDaySql, recent30.params()), rs -> {
            java.sql.Date d = rs.getDate(1);
            if (d != null) {
                byDay.put(d.toLocalDate(), rs.getLong(2));
            }
        });
        LocalDate startDay = LocalDate.now(ZoneOffset.UTC).minusDays(ACTIVITY_DAYS - 1L);
        List<Long> perDay = new ArrayList<>(ACTIVITY_DAYS);
        for (int i = 0; i < ACTIVITY_DAYS; i++) {
            perDay.add(byDay.getOrDefault(startDay.plusDays(i), 0L));
        }

        // Action breakdown over the last 30 days (top 8)
        String byActionSql = "SELECT a.action, COUNT(*) AS cnt "
            + joins + recent30.whereSql() + " GROUP BY a.action ORDER BY cnt DESC, a.action ASC LIMIT 8";
        List<ActionCount> byAction = jdbc.query(con -> prepare(con, byActionSql, recent30.params()),
            (rs, idx) -> new ActionCount(rs.getString(1), rs.getLong(2)));

        // Distinct actions and entities for filter dropdowns
        String actionsSql = "SELECT DISTINCT a.action " + joins + clause.whereSql() + " ORDER BY a.action ASC";
        List<String> actions = jdbc.query(con -> prepare(con, actionsSql, clause.params()),
            (rs, idx) -> rs.getString(1));

        String entitiesSql = "SELECT DISTINCT a.entite " + joins + clause.whereSql() + " ORDER BY a.entite ASC";
        List<String> entities = jdbc.query(con -> prepare(con, entitiesSql, clause.params()),
            (rs, idx) -> rs.getString(1));

        // Latest 10 sensitive / security events
        FilterClause sensitiveClause = clause.and("a.action = ANY (?)", new StringArrayParam(sensitiveArr));
        String sensitiveSql = SELECT_COLUMNS + " " + sensitiveClause.whereSql()
            + " ORDER BY a.cree_le DESC, a.id DESC LIMIT 10";
        List<AuditLogRecordResponse> recentSensitive = jdbc.query(
            con -> prepare(con, sensitiveSql, sensitiveClause.params()), (rs, idx) -> mapRecord(rs));

        return new AuditSummaryResponse(kpis[0], kpis[1], kpis[2], kpis[3], kpis[4],
            perDay, byAction, actions, entities, recentSensitive);
    }

    /** Exports filtered audit entries as CSV (capped at 5,000 rows, formula-injection safe). */
    @Transactional(readOnly = true)
    public String exportCsv(String q, String action, String entite, String ecole,
                            Instant from, Instant to, Boolean sensitiveOnly) {
        StringBuilder csv = new StringBuilder("ID;Date (UTC);School;Actor;Login;Action;Entity;Entity ID;IP;Reason;Changes\n");
        Optional<FilterClause> filter = buildFilter(q, action, entite, ecole, from, to, sensitiveOnly);
        if (filter.isEmpty()) {
            return csv.toString();
        }
        FilterClause clause = filter.get();
        String sql = SELECT_COLUMNS + " " + clause.whereSql()
            + " ORDER BY a.cree_le DESC, a.id DESC LIMIT ?";
        List<Object> params = new ArrayList<>(clause.params());
        params.add(EXPORT_LIMIT);
        List<AuditLogRecordResponse> rows = jdbc.query(con -> prepare(con, sql, params), (rs, idx) -> mapRecord(rs));
        for (AuditLogRecordResponse r : rows) {
            String diff = r.changements().stream()
                .map(c -> c.champ() + ": " + (c.avant() == null ? "-" : c.avant()) + " -> " + (c.apres() == null ? "-" : c.apres()))
                .collect(Collectors.joining(" | "));
            csv.append(csvCell(String.valueOf(r.id()))).append(';')
                .append(csvCell(r.date() == null ? "" : r.date().toString())).append(';')
                .append(csvCell(r.ecoleCode())).append(';')
                .append(csvCell(r.auteur())).append(';')
                .append(csvCell(r.auteurLogin())).append(';')
                .append(csvCell(r.action())).append(';')
                .append(csvCell(r.entite())).append(';')
                .append(csvCell(r.entiteId() == null ? "" : String.valueOf(r.entiteId()))).append(';')
                .append(csvCell(r.adresseIp())).append(';')
                .append(csvCell(r.motif())).append(';')
                .append(csvCell(diff)).append('\n');
        }
        return csv.toString();
    }

    /** True when the action represents a security alert or sensitive modification needing auditor attention. */
    public static boolean isSensitive(String action) {
        return action != null && SENSITIVE_ACTIONS.contains(action.toUpperCase(Locale.ROOT));
    }

    /**
     * Escapes a CSV cell for semicolon-delimited Excel files and neutralizes spreadsheet formula injection
     * (cells starting with =, +, -, @, tab or CR).
     */
    static String csvCell(String raw) {
        if (raw == null || raw.isEmpty()) {
            return "";
        }
        String value = raw.replace("\r\n", " ").replace('\n', ' ').replace('\r', ' ');
        char first = value.charAt(0);
        if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t') {
            value = "'" + value;
        }
        if (value.indexOf(';') >= 0 || value.indexOf('"') >= 0) {
            return '"' + value.replace("\"", "\"\"") + '"';
        }
        return value;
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

    // ------------------------------------------------------------------ query building

    private Optional<FilterClause> buildFilter(String q, String action, String entite, String ecole,
                                               Instant from, Instant to, Boolean sensitiveOnly) {
        Optional<FilterClause> base = buildScopeFilter(ecole);
        if (base.isEmpty()) {
            return Optional.empty();
        }
        FilterClause clause = base.get();
        if (action != null && !action.isBlank()) {
            clause = clause.and("UPPER(a.action) = ?", action.trim().toUpperCase(Locale.ROOT));
        }
        if (entite != null && !entite.isBlank()) {
            clause = clause.and("LOWER(a.entite) = ?", entite.trim().toLowerCase(Locale.ROOT));
        }
        if (from != null) {
            clause = clause.and("a.cree_le >= ?", Timestamp.from(from));
        }
        if (to != null) {
            clause = clause.and("a.cree_le <= ?", Timestamp.from(to));
        }
        if (Boolean.TRUE.equals(sensitiveOnly)) {
            clause = clause.and("a.action = ANY (?)", new StringArrayParam(SENSITIVE_ACTIONS.toArray(String[]::new)));
        }
        if (q != null && !q.isBlank()) {
            String pattern = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
            clause = clause.and(
                "(LOWER(a.entite) LIKE ? OR LOWER(a.action) LIKE ? OR LOWER(COALESCE(a.motif, '')) LIKE ? "
                    + "OR LOWER(COALESCE(u.login, '')) LIKE ? OR LOWER(COALESCE(u.nom, '')) LIKE ? "
                    + "OR LOWER(COALESCE(u.prenom, '')) LIKE ? OR LOWER(COALESCE(e.code, '')) LIKE ? "
                    + "OR LOWER(COALESCE(a.nouvelle_valeur::text, '')) LIKE ? "
                    + "OR LOWER(COALESCE(a.ancienne_valeur::text, '')) LIKE ?)",
                pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern);
        }
        return Optional.of(clause);
    }

    /**
     * Strict multi-tenant visibility:
     * - An every-school account sees all rows (and may narrow to any specific school code).
     * - A school-scoped account only sees rows tagged with its schools, or untagged rows whose actor and
     *   (when entity is Utilisateur) target belong to its schools — never another school's activity.
     */
    private Optional<FilterClause> buildScopeFilter(String ecoleCode) {
        Set<Ecole> ownSchools = scope.schools();
        boolean everySchool = scope.managesEverySchool();

        if (ecoleCode != null && !ecoleCode.isBlank()) {
            String wanted = ecoleCode.trim().toUpperCase(Locale.ROOT);
            Optional<Ecole> match = ownSchools.stream()
                .filter(s -> s.getCode().equalsIgnoreCase(wanted))
                .findFirst();
            if (match.isEmpty()) {
                return Optional.empty();
            }
            Long[] single = new Long[] {match.get().getId()};
            return Optional.of(new FilterClause(
                List.of(schoolVisibilitySql()),
                List.of(new LongArrayParam(single), new LongArrayParam(single), new LongArrayParam(single))));
        }

        if (everySchool) {
            return Optional.of(FilterClause.empty());
        }
        if (ownSchools.isEmpty()) {
            return Optional.empty();
        }
        Long[] ids = ownSchools.stream().map(Ecole::getId).toArray(Long[]::new);
        return Optional.of(new FilterClause(
            List.of(schoolVisibilitySql()),
            List.of(new LongArrayParam(ids), new LongArrayParam(ids), new LongArrayParam(ids))));
    }

    private static String schoolVisibilitySql() {
        return "(a.ecole_id = ANY (?) OR (a.ecole_id IS NULL "
            + "AND (a.utilisateur_id IS NULL "
            + "OR EXISTS (SELECT 1 FROM utilisateur_ecole ue WHERE ue.utilisateur_id = a.utilisateur_id AND ue.ecole_id = ANY (?))) "
            + "AND (a.entite <> 'Utilisateur' OR a.entite_id IS NULL "
            + "OR NOT EXISTS (SELECT 1 FROM utilisateur_ecole tue WHERE tue.utilisateur_id = a.entite_id) "
            + "OR EXISTS (SELECT 1 FROM utilisateur_ecole tue WHERE tue.utilisateur_id = a.entite_id AND tue.ecole_id = ANY (?)))))";
    }

    private AuditLogRecordResponse mapRecord(ResultSet rs) throws SQLException {
        Timestamp at = rs.getTimestamp(2);
        String action = rs.getString(5);
        Map<String, Object> before = read(rs.getString(7));
        Map<String, Object> after = read(rs.getString(8));
        return new AuditLogRecordResponse(
            rs.getLong(1),
            at == null ? null : at.toInstant(),
            rs.getString(3),
            rs.getObject(4) == null ? null : rs.getLong(4),
            action,
            author(rs.getString(10), rs.getString(11), rs.getString(12)),
            rs.getString(12),
            rs.getString(13),
            rs.getString(9),
            rs.getString(6),
            isSensitive(action),
            changes(before, after),
            before,
            after);
    }

    private static PreparedStatement prepare(Connection con, String sql, List<Object> params) throws SQLException {
        PreparedStatement ps = con.prepareStatement(sql);
        for (int i = 0; i < params.size(); i++) {
            Object val = params.get(i);
            int idx = i + 1;
            if (val instanceof LongArrayParam arr) {
                Array sqlArr = con.createArrayOf("bigint", arr.values());
                ps.setArray(idx, sqlArr);
            } else if (val instanceof StringArrayParam arr) {
                Array sqlArr = con.createArrayOf("text", arr.values());
                ps.setArray(idx, sqlArr);
            } else {
                ps.setObject(idx, val);
            }
        }
        return ps;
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

    private record LongArrayParam(Long[] values) {
    }

    private record StringArrayParam(String[] values) {
    }

    private record FilterClause(List<String> predicates, List<Object> params) {
        static FilterClause empty() {
            return new FilterClause(List.of(), List.of());
        }

        FilterClause and(String predicate, Object... values) {
            List<String> nextPredicates = new ArrayList<>(predicates);
            nextPredicates.add(predicate);
            List<Object> nextParams = new ArrayList<>(params);
            Collections.addAll(nextParams, values);
            return new FilterClause(nextPredicates, nextParams);
        }

        String whereSql() {
            return predicates.isEmpty() ? "" : "WHERE " + String.join(" AND ", predicates);
        }
    }
}
