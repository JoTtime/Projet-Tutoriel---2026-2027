package cm.saintjean.deliberation.academic.service;

import cm.saintjean.deliberation.academic.dto.SchoolCopySummary;
import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.identity.service.RoleService;
import cm.saintjean.deliberation.security.CurrentUser;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Copies the academic configuration of one school into a newly created school inside the same transaction (PB-64).
 * Copies cycles, levels, programmes, specialisations, school-scoped academic parameters, active passing rules
 * (with their conditions) and active school-owned roles. Never copies users, students, cohorts, marks, deliberations,
 * logos, contacts or e-mail domains.
 */
@Component
public class SchoolConfigurationCopy {

    private static final int MAX_RULE_CODE = 40;
    private static final int MAX_RULE_LABEL = 200;

    private final JdbcTemplate jdbc;
    private final RoleService roleService;

    public SchoolConfigurationCopy(JdbcTemplate jdbc, RoleService roleService) {
        this.jdbc = jdbc;
        this.roleService = roleService;
    }

    @Transactional
    public SchoolCopySummary copy(Ecole source, Ecole target) {
        Long sourceId = source.getId();
        Long targetId = target.getId();

        long cycles = jdbc.update(
            "INSERT INTO cycle (ecole_id, code, libelle) "
                + "SELECT ?, code, libelle FROM cycle WHERE ecole_id = ?",
            targetId, sourceId);

        long levels = jdbc.update(
            "INSERT INTO niveau (ecole_id, numero, libelle) "
                + "SELECT ?, numero, libelle FROM niveau WHERE ecole_id = ?",
            targetId, sourceId);

        long programmes = jdbc.update(
            "INSERT INTO filiere (ecole_id, libelle) "
                + "SELECT ?, libelle FROM filiere WHERE ecole_id = ?",
            targetId, sourceId);

        long specialisations = jdbc.update(
            "INSERT INTO specialite (filiere_id, libelle) "
                + "SELECT nf.id, s.libelle "
                + "  FROM specialite s "
                + "  JOIN filiere sf ON sf.id = s.filiere_id "
                + "  JOIN filiere nf ON nf.ecole_id = ? AND nf.libelle = sf.libelle "
                + " WHERE sf.ecole_id = ?",
            targetId, sourceId);

        long parameters = jdbc.update(
            "INSERT INTO parametre_academique (code, ecole_id, valeur, description) "
                + "SELECT code, ?, valeur, description "
                + "  FROM parametre_academique "
                + " WHERE ecole_id = ?",
            targetId, sourceId);

        long rules = copyActiveRules(source, target);
        long roles = roleService.copySchoolRoles(source, target);

        return new SchoolCopySummary(cycles, levels, programmes, specialisations, parameters, rules, roles);
    }

    private long copyActiveRules(Ecole source, Ecole target) {
        Long sourceId = source.getId();
        Long targetId = target.getId();
        Long actorId = CurrentUser.idOrNull();

        List<SourceRule> activeRules = jdbc.query(
            "SELECT r.id, r.code, r.version, r.libelle, nc.id AS new_cycle_id, nf.id AS new_filiere_id, "
                + "r.niveau_depart, r.annee_academique_id "
                + "  FROM regle_passage r "
                + "  JOIN cycle sc ON sc.id = r.cycle_id "
                + "  JOIN cycle nc ON nc.ecole_id = ? AND nc.code = sc.code "
                + "  LEFT JOIN filiere sf ON sf.id = r.filiere_id "
                + "  LEFT JOIN filiere nf ON nf.ecole_id = ? AND nf.libelle = sf.libelle "
                + " WHERE sc.ecole_id = ? AND r.active = TRUE "
                + " ORDER BY r.id",
            (rs, rowNum) -> new SourceRule(
                rs.getLong("id"),
                rs.getString("code"),
                rs.getInt("version"),
                rs.getString("libelle"),
                rs.getLong("new_cycle_id"),
                (Long) rs.getObject("new_filiere_id"),
                rs.getShort("niveau_depart"),
                (Long) rs.getObject("annee_academique_id")),
            targetId, targetId, sourceId);

        for (SourceRule rule : activeRules) {
            String newCode = freeRuleCode(rule.code(), source.getCode(), target.getCode(),
                targetId, rule.id(), rule.version());
            String newLabel = rewriteRuleLabel(rule.libelle(), source.getCode(), target.getCode());
            jdbc.update(
                "INSERT INTO regle_passage "
                    + "(code, version, libelle, cycle_id, filiere_id, niveau_depart, annee_academique_id, active, cree_par) "
                    + "VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, ?)",
                newCode, rule.version(), newLabel, rule.newCycleId(), rule.newFiliereId(),
                rule.niveauDepart(), rule.anneeAcademiqueId(), actorId);
        }

        if (!activeRules.isEmpty()) {
            jdbc.update(
                "INSERT INTO condition_regle "
                    + "(regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible, ue_id) "
                    + "SELECT nr.id, c.groupe, c.ordre, c.variable, c.operateur, c.valeur, c.niveau_cible, c.ue_id "
                    + "  FROM condition_regle c "
                    + "  JOIN regle_passage sr ON sr.id = c.regle_id "
                    + "  JOIN cycle sc ON sc.id = sr.cycle_id "
                    + "  JOIN cycle nc ON nc.ecole_id = ? AND nc.code = sc.code "
                    + "  LEFT JOIN filiere sf ON sf.id = sr.filiere_id "
                    + "  LEFT JOIN filiere nf ON nf.ecole_id = ? AND nf.libelle = sf.libelle "
                    + "  JOIN regle_passage nr ON nr.active = TRUE "
                    + "   AND nr.cycle_id = nc.id "
                    + "   AND nr.niveau_depart = sr.niveau_depart "
                    + "   AND COALESCE(nr.filiere_id, 0) = COALESCE(nf.id, 0) "
                    + "   AND COALESCE(nr.annee_academique_id, 0) = COALESCE(sr.annee_academique_id, 0) "
                    + " WHERE sc.ecole_id = ? AND sr.active = TRUE",
                targetId, targetId, sourceId);
        }

        return activeRules.size();
    }

    /**
     * Removes a leading {@code <sourceCode>_} prefix if present and puts {@code <targetCode>_} in front.
     * Falls back to a school-and-rule-id code when too long (> 40 chars) or already taken.
     */
    String freeRuleCode(String originalCode, String sourceCode, String targetCode,
                        Long targetSchoolId, Long sourceRuleId, int version) {
        String sourcePrefix = sourceCode.toUpperCase(Locale.ROOT) + "_";
        String stripped = originalCode.toUpperCase(Locale.ROOT).startsWith(sourcePrefix)
            ? originalCode.substring(sourcePrefix.length())
            : originalCode;
        String preferred = targetCode.toUpperCase(Locale.ROOT) + "_" + stripped;
        if (preferred.length() <= MAX_RULE_CODE && !ruleCodeExists(preferred, version)) {
            return preferred;
        }
        String fallback = "E" + targetSchoolId + "_R" + sourceRuleId;
        if (fallback.length() > MAX_RULE_CODE) {
            fallback = fallback.substring(0, MAX_RULE_CODE);
        }
        String candidate = fallback;
        for (int n = 2; ruleCodeExists(candidate, version); n++) {
            String suffix = "_" + n;
            int maxBase = MAX_RULE_CODE - suffix.length();
            candidate = (fallback.length() > maxBase ? fallback.substring(0, maxBase) : fallback) + suffix;
        }
        return candidate;
    }

    private boolean ruleCodeExists(String code, int version) {
        Long count = jdbc.queryForObject(
            "SELECT count(*) FROM regle_passage WHERE code = ? AND version = ?",
            Long.class, code, version);
        return count != null && count > 0;
    }

    /** Replaces a leading source school code in the rule name with the new school code. */
    static String rewriteRuleLabel(String label, String sourceCode, String targetCode) {
        if (label == null || sourceCode == null || sourceCode.isBlank()) {
            return label;
        }
        Pattern leadingCode = Pattern.compile("^" + Pattern.quote(sourceCode) + "(?=$|[\\s_:/-])",
            Pattern.CASE_INSENSITIVE);
        String rewritten = leadingCode.matcher(label).replaceFirst(targetCode);
        return rewritten.length() > MAX_RULE_LABEL ? rewritten.substring(0, MAX_RULE_LABEL) : rewritten;
    }

    private record SourceRule(
        Long id,
        String code,
        int version,
        String libelle,
        Long newCycleId,
        Long newFiliereId,
        short niveauDepart,
        Long anneeAcademiqueId) {
    }
}
