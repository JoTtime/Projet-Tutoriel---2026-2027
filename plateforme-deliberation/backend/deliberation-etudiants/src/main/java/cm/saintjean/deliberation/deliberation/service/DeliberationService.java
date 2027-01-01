package cm.saintjean.deliberation.deliberation.service;

import cm.saintjean.deliberation.academic.entity.AnneeAcademique;
import cm.saintjean.deliberation.academic.entity.Classe;
import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.academic.entity.Filiere;
import cm.saintjean.deliberation.academic.entity.StatutAnnee;
import cm.saintjean.deliberation.academic.repository.AnneeAcademiqueRepository;
import cm.saintjean.deliberation.academic.repository.ClasseRepository;
import cm.saintjean.deliberation.audit.dto.AuditEntryResponse;
import cm.saintjean.deliberation.audit.service.AuditQueryService;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.deliberation.dto.CohortOptionResponse;
import cm.saintjean.deliberation.deliberation.dto.DeliberationResponse;
import cm.saintjean.deliberation.deliberation.dto.EligibleJuryUserResponse;
import cm.saintjean.deliberation.deliberation.dto.JuryMemberResponse;
import cm.saintjean.deliberation.deliberation.dto.OpenDeliberationRequest;
import cm.saintjean.deliberation.deliberation.dto.RuleSummaryResponse;
import cm.saintjean.deliberation.deliberation.dto.UpdateJuryRequest;
import cm.saintjean.deliberation.deliberation.entity.Deliberation;
import cm.saintjean.deliberation.deliberation.entity.DeliberationJury;
import cm.saintjean.deliberation.deliberation.entity.RoleJury;
import cm.saintjean.deliberation.deliberation.repository.DeliberationRepository;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.exception.ConflictException;
import cm.saintjean.deliberation.exception.NotFoundException;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.identity.service.AdminScope;
import cm.saintjean.deliberation.rules.entity.ReglePassage;
import cm.saintjean.deliberation.rules.service.ActiveRuleResolver;
import cm.saintjean.deliberation.security.AccessControlService;
import cm.saintjean.deliberation.security.CurrentUser;
import cm.saintjean.deliberation.security.Permission;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Deliberation session opening and jury appointment (PB-28, algorithm A13 openSession, UC-13, SFR-25).
 * Every authorization check is permission-based (never by hardcoded role name), every query is scoped to
 * the caller's affiliated school(s), and every change is written to the append-only audit log in the same
 * transaction.
 */
@Service
public class DeliberationService {

    static final String ENTITY_DELIBERATION = "Deliberation";

    private static final Permission PERMISSION_CHAIR = Permission.SET_THRESHOLD;
    private static final Permission PERMISSION_MEMBER = Permission.DECIDE;

    private final DeliberationRepository deliberations;
    private final AnneeAcademiqueRepository years;
    private final ClasseRepository classes;
    private final UtilisateurRepository users;
    private final ActiveRuleResolver ruleResolver;
    private final AdminScope scope;
    private final AccessControlService access;
    private final AuditService audit;
    private final AuditQueryService auditQuery;
    private final Clock clock;

    public DeliberationService(DeliberationRepository deliberations,
                               AnneeAcademiqueRepository years,
                               ClasseRepository classes,
                               UtilisateurRepository users,
                               ActiveRuleResolver ruleResolver,
                               AdminScope scope,
                               AccessControlService access,
                               AuditService audit,
                               AuditQueryService auditQuery,
                               Clock clock) {
        this.deliberations = deliberations;
        this.years = years;
        this.classes = classes;
        this.users = users;
        this.ruleResolver = ruleResolver;
        this.scope = scope;
        this.access = access;
        this.audit = audit;
        this.auditQuery = auditQuery;
        this.clock = clock;
    }

    // ------------------------------------------------------------------ reading

    @Transactional(readOnly = true)
    public List<DeliberationResponse> list(Long anneeAcademiqueId) {
        Set<Long> schoolIds = scope.schoolIds();
        if (schoolIds.isEmpty()) {
            return List.of();
        }
        return deliberations.findBySchoolIdsAndYear(schoolIds, anneeAcademiqueId).stream()
            .map(DeliberationService::toResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public DeliberationResponse get(Long id) {
        return toResponse(findAccessible(id));
    }

    @Transactional(readOnly = true)
    public List<AuditEntryResponse> history(Long id) {
        Deliberation session = findAccessible(id);
        return auditQuery.history(Map.of(ENTITY_DELIBERATION, List.of(session.getId())));
    }

    /** Cohorts of the caller's school(s), enriched with any existing session and active rule for the year. */
    @Transactional(readOnly = true)
    public List<CohortOptionResponse> listCohorts(Long anneeAcademiqueId) {
        AnneeAcademique year = findYear(anneeAcademiqueId);
        Set<Long> schoolIds = scope.schoolIds();
        if (schoolIds.isEmpty()) {
            return List.of();
        }
        Map<Long, Deliberation> sessionsByClasse = new HashMap<>();
        for (Deliberation session : deliberations.findBySchoolIdsAndYear(schoolIds, year.getId())) {
            if (session.getClasse() != null) {
                sessionsByClasse.put(session.getClasse().getId(), session);
            }
        }
        return classes.findBySchoolIds(schoolIds).stream()
            .map(classe -> toCohortOption(classe, year.getId(), sessionsByClasse.get(classe.getId())))
            .toList();
    }

    /**
     * Active jury users affiliated with the caller's school(s), flagging who can chair a session.
     * When {@code classeId} is provided, results are narrowed strictly to that cohort's school
     * (so multi-school officers only see eligible jury users of the target school).
     */
    @Transactional(readOnly = true)
    public List<EligibleJuryUserResponse> listEligibleJuryUsers(Long classeId) {
        Set<Long> schoolIds;
        if (classeId != null) {
            Classe classe = classes.findById(classeId)
                .orElseThrow(() -> new NotFoundException("Cohort " + classeId + " not found"));
            Ecole targetSchool = classe.getCycle().getEcole();
            if (!scope.contains(targetSchool)) {
                throw new NotFoundException("Cohort " + classeId + " not found");
            }
            schoolIds = Set.of(targetSchool.getId());
        } else {
            schoolIds = scope.schoolIds();
        }
        if (schoolIds.isEmpty()) {
            return List.of();
        }
        return users.findActiveInSchoolsWithPermission(schoolIds, PERMISSION_MEMBER.name()).stream()
            .map(user -> new EligibleJuryUserResponse(
                user.getId(),
                user.getNom(),
                user.getPrenom(),
                user.getEmail(),
                user.roleCodes(),
                access.holds(user, PERMISSION_CHAIR)))
            .toList();
    }

    // ------------------------------------------------------------------ commands (A13)

    /** Opens a deliberation session (status OUVERTE) with the active rule version and appointed jury. */
    @Transactional
    public DeliberationResponse openSession(OpenDeliberationRequest request) {
        AnneeAcademique year = findYear(request.anneeAcademiqueId());
        if (year.getStatut() != StatutAnnee.OUVERTE) {
            throw new BusinessException("The academic year " + year.getLibelle() + " is " + year.getStatut()
                + ": a deliberation session can only be opened in an OUVERTE year");
        }

        Classe classe = classes.findById(request.classeId())
            .orElseThrow(() -> new NotFoundException("Cohort " + request.classeId() + " not found"));
        Ecole school = classe.getCycle().getEcole();
        if (!scope.contains(school)) {
            throw new NotFoundException("Cohort " + request.classeId() + " not found");
        }
        if (!school.isActif()) {
            throw new BusinessException("School '" + school.getCode()
                + "' is deactivated: no deliberation session can be opened");
        }

        Filiere filiere = classe.resolvedFiliere();
        if (filiere == null) {
            throw new BusinessException("Cohort " + classe.getLibelle()
                + " is not linked to a programme (filière); configure it before opening a session");
        }

        if (deliberations.existsByAnneeAcademiqueIdAndClasseId(year.getId(), classe.getId())) {
            throw new ConflictException("A deliberation session already exists for cohort "
                + classe.getLibelle() + " in " + year.getLibelle());
        }

        ReglePassage activeRule = ruleResolver
            .findActiveRule(classe.getCycle().getId(), filiere.getId(), classe.getNiveau(), year.getId())
            .orElseThrow(() -> new BusinessException("No active progression rule found for "
                + classe.getCycle().getLibelle() + " / " + filiere.getLibelle()
                + " level " + classe.getNiveau() + " (" + year.getLibelle() + ")"));

        ValidatedJury jury = validateJury(request.presidentId(), request.membreIds(), school);
        Utilisateur actor = currentUser();
        Instant now = Instant.now(clock);

        Deliberation session = Deliberation.ouvrir(year, classe, filiere, activeRule, actor, now);
        session.replaceJury(jury.chair(), jury.members(), actor, now);
        session = deliberations.save(session);

        audit.logInSchool(school.getId(), ENTITY_DELIBERATION, session.getId(), "OPEN",
            null, snapshot(session), blankToNull(request.motif()));
        return toResponse(session);
    }

    /** Updates the appointed jury while the session is still OUVERTE. */
    @Transactional
    public DeliberationResponse updateJury(Long id, UpdateJuryRequest request) {
        Deliberation session = findAccessible(id);
        if (!session.getStatut().allowsJuryChange()) {
            throw new BusinessException("Jury can only be modified while the session is OUVERTE (current status: "
                + session.getStatut() + ")");
        }
        Ecole school = session.getCycle().getEcole();
        ValidatedJury jury = validateJury(request.presidentId(), request.membreIds(), school);
        Map<String, Object> before = jurySnapshot(session);

        Utilisateur actor = currentUser();
        Instant now = Instant.now(clock);
        session.replaceJury(jury.chair(), jury.members(), actor, now);
        session = deliberations.save(session);

        audit.logInSchool(school.getId(), ENTITY_DELIBERATION, session.getId(), "UPDATE_JURY",
            before, jurySnapshot(session), blankToNull(request.motif()));
        return toResponse(session);
    }

    // ------------------------------------------------------------------ validation helpers

    private record ValidatedJury(Utilisateur chair, List<Utilisateur> members) {
    }

    private ValidatedJury validateJury(Long presidentId, List<Long> rawMemberIds, Ecole school) {
        if (presidentId == null) {
            throw new BusinessException("Exactly one jury chair must be appointed");
        }
        if (rawMemberIds == null || rawMemberIds.isEmpty()) {
            throw new BusinessException("At least one jury member must be appointed in addition to the chair");
        }

        Set<Long> uniqueMemberIds = new LinkedHashSet<>();
        for (Long memberId : rawMemberIds) {
            if (memberId == null) {
                throw new BusinessException("Jury member ID cannot be null");
            }
            if (memberId.equals(presidentId)) {
                throw new BusinessException("The jury chair cannot also be listed as a jury member");
            }
            if (!uniqueMemberIds.add(memberId)) {
                throw new BusinessException("A jury member cannot be appointed twice");
            }
        }

        Utilisateur chair = loadEligibleUser(presidentId, school, PERMISSION_CHAIR, "chair");
        List<Utilisateur> members = new ArrayList<>();
        for (Long memberId : uniqueMemberIds) {
            members.add(loadEligibleUser(memberId, school, PERMISSION_MEMBER, "member"));
        }
        return new ValidatedJury(chair, members);
    }

    private Utilisateur loadEligibleUser(Long userId, Ecole school, Permission requiredPermission, String label) {
        Utilisateur user = users.findById(userId)
            .orElseThrow(() -> new NotFoundException("User " + userId + " not found"));
        if (!user.isActif()) {
            throw new BusinessException("Jury " + label + " " + fullName(user) + " is deactivated");
        }
        boolean inSchool = user.getEcoles().stream()
            .anyMatch(e -> e.getCode().equalsIgnoreCase(school.getCode()));
        if (!inSchool) {
            throw new BusinessException("Jury " + label + " " + fullName(user)
                + " does not belong to school " + school.getCode());
        }
        if (!access.holds(user, requiredPermission)) {
            throw new BusinessException("User " + fullName(user)
                + " does not hold the required permission (" + requiredPermission + ") to be appointed jury " + label);
        }
        return user;
    }

    private AnneeAcademique findYear(Long id) {
        return years.findById(id)
            .orElseThrow(() -> new NotFoundException("Academic year " + id + " not found"));
    }

    private Deliberation findAccessible(Long id) {
        Deliberation session = deliberations.findById(id)
            .orElseThrow(() -> new NotFoundException("Deliberation session " + id + " not found"));
        if (!scope.contains(session.getCycle().getEcole())) {
            throw new NotFoundException("Deliberation session " + id + " not found");
        }
        return session;
    }

    private Utilisateur currentUser() {
        Long id = CurrentUser.require().getId();
        return users.findById(id).orElseThrow(() -> new NotFoundException("Authenticated user not found"));
    }

    // ------------------------------------------------------------------ mapping & audit snapshots

    private CohortOptionResponse toCohortOption(Classe classe, Long anneeId, Deliberation existing) {
        Filiere filiere = classe.resolvedFiliere();
        RuleSummaryResponse activeRule = filiere == null
            ? null
            : ruleResolver.findActiveRule(classe.getCycle().getId(), filiere.getId(), classe.getNiveau(), anneeId)
                .map(DeliberationService::toRuleSummary)
                .orElse(null);
        return new CohortOptionResponse(
            classe.getId(),
            classe.getLibelle(),
            classe.getCycle().getEcole().getCode(),
            classe.getCycle().getId(),
            classe.getCycle().getCode(),
            classe.getCycle().getLibelle(),
            filiere != null ? filiere.getId() : null,
            filiere != null ? filiere.getLibelle() : null,
            classe.getSpecialite() != null ? classe.getSpecialite().getLibelle() : null,
            classe.getNiveau(),
            existing != null ? existing.getId() : null,
            existing != null ? existing.getStatut() : null,
            activeRule);
    }

    static DeliberationResponse toResponse(Deliberation d) {
        JuryMemberResponse chair = d.getJury().stream()
            .filter(j -> j.getRoleJury() == RoleJury.PRESIDENT)
            .findFirst()
            .map(DeliberationService::toJuryMember)
            .orElse(null);
        List<JuryMemberResponse> members = d.getJury().stream()
            .filter(j -> j.getRoleJury() == RoleJury.MEMBRE)
            .sorted(Comparator.comparing(m -> fullName(m.getUtilisateur())))
            .map(DeliberationService::toJuryMember)
            .toList();
        return new DeliberationResponse(
            d.getId(),
            d.getAnneeAcademique().getId(),
            d.getAnneeAcademique().getLibelle(),
            d.getCycle().getEcole().getCode(),
            d.getCycle().getId(),
            d.getCycle().getCode(),
            d.getCycle().getLibelle(),
            d.getFiliere().getId(),
            d.getFiliere().getLibelle(),
            d.getClasse() != null && d.getClasse().getSpecialite() != null
                ? d.getClasse().getSpecialite().getLibelle()
                : null,
            d.getClasse() != null ? d.getClasse().getId() : null,
            d.getClasse() != null ? d.getClasse().getLibelle() : null,
            d.getNiveau(),
            d.getStatut(),
            d.getReglePassage() != null ? toRuleSummary(d.getReglePassage()) : null,
            chair,
            members,
            d.getCreePar() != null ? fullName(d.getCreePar()) : null,
            d.getCreeLe());
    }

    private static JuryMemberResponse toJuryMember(DeliberationJury member) {
        Utilisateur u = member.getUtilisateur();
        return new JuryMemberResponse(u.getId(), u.getNom(), u.getPrenom(), u.getEmail(),
            member.getRoleJury(), member.getDesigneLe());
    }

    private static RuleSummaryResponse toRuleSummary(ReglePassage r) {
        return new RuleSummaryResponse(r.getId(), r.getCode(), r.getVersion(), r.getLibelle());
    }

    private static Map<String, Object> snapshot(Deliberation d) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("annee", d.getAnneeAcademique().getLibelle());
        values.put("ecole", d.getCycle().getEcole().getCode());
        values.put("cycle", d.getCycle().getCode());
        values.put("filiere", d.getFiliere().getLibelle());
        values.put("classe", d.getClasse() != null ? d.getClasse().getLibelle() : null);
        values.put("niveau", (int) d.getNiveau());
        values.put("statut", d.getStatut().name());
        values.put("regle", d.getReglePassage() != null
            ? d.getReglePassage().getCode() + " v" + d.getReglePassage().getVersion()
            : null);
        values.putAll(jurySnapshot(d));
        return values;
    }

    private static Map<String, Object> jurySnapshot(Deliberation d) {
        Map<String, Object> values = new LinkedHashMap<>();
        String chair = d.getJury().stream()
            .filter(j -> j.getRoleJury() == RoleJury.PRESIDENT)
            .map(j -> fullName(j.getUtilisateur()))
            .findFirst()
            .orElse(null);
        String members = d.getJury().stream()
            .filter(j -> j.getRoleJury() == RoleJury.MEMBRE)
            .map(j -> fullName(j.getUtilisateur()))
            .sorted()
            .collect(Collectors.joining(", "));
        values.put("president", chair);
        values.put("membres", members);
        return values;
    }

    private static String fullName(Utilisateur u) {
        return (u.getPrenom() + " " + u.getNom()).trim();
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
