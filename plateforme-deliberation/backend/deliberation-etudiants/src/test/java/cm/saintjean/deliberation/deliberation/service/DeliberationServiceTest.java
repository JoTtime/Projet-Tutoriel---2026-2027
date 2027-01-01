package cm.saintjean.deliberation.deliberation.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.entity.AnneeAcademique;
import cm.saintjean.deliberation.academic.entity.Classe;
import cm.saintjean.deliberation.academic.entity.Cycle;
import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.academic.entity.Filiere;
import cm.saintjean.deliberation.academic.repository.AnneeAcademiqueRepository;
import cm.saintjean.deliberation.academic.repository.ClasseRepository;
import cm.saintjean.deliberation.audit.service.AuditQueryService;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.deliberation.dto.DeliberationResponse;
import cm.saintjean.deliberation.deliberation.dto.OpenDeliberationRequest;
import cm.saintjean.deliberation.deliberation.dto.UpdateJuryRequest;
import cm.saintjean.deliberation.deliberation.entity.Deliberation;
import cm.saintjean.deliberation.deliberation.entity.StatutDeliberation;
import cm.saintjean.deliberation.deliberation.repository.DeliberationRepository;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.exception.ConflictException;
import cm.saintjean.deliberation.exception.NotFoundException;
import cm.saintjean.deliberation.identity.entity.Role;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.identity.service.AdminScope;
import cm.saintjean.deliberation.rules.entity.ReglePassage;
import cm.saintjean.deliberation.rules.service.ActiveRuleResolver;
import cm.saintjean.deliberation.security.AccessControlService;
import cm.saintjean.deliberation.security.Permission;
import cm.saintjean.deliberation.security.UserPrincipal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

/** PB-28 (A13 openSession): status OUVERTE, cohort uniqueness, active rule, school & permission-based jury checks, audit. */
class DeliberationServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-30T09:00:00Z");

    private DeliberationRepository deliberations;
    private AnneeAcademiqueRepository years;
    private ClasseRepository classes;
    private UtilisateurRepository users;
    private ActiveRuleResolver ruleResolver;
    private AdminScope scope;
    private AuditService audit;
    private AuditQueryService auditQuery;
    private DeliberationService service;

    private Ecole sji;
    private Ecole sjm;
    private AnneeAcademique openYear;
    private Classe ing1;
    private ReglePassage activeRule;
    private Utilisateur officer;
    private Utilisateur chair;
    private Utilisateur member1;
    private Utilisateur member2;

    @BeforeEach
    void setUp() {
        deliberations = mock(DeliberationRepository.class);
        years = mock(AnneeAcademiqueRepository.class);
        classes = mock(ClasseRepository.class);
        users = mock(UtilisateurRepository.class);
        ruleResolver = mock(ActiveRuleResolver.class);
        scope = mock(AdminScope.class);
        audit = mock(AuditService.class);
        auditQuery = mock(AuditQueryService.class);
        Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);

        service = new DeliberationService(deliberations, years, classes, users, ruleResolver, scope,
            new AccessControlService(), audit, auditQuery, clock);

        sji = school(1L, "SJI", "Saint Jean Ingénieur");
        sjm = school(2L, "SJM", "Saint Jean School of Management");

        openYear = AnneeAcademique.planifier("2026-2027", LocalDate.of(2026, 10, 1), LocalDate.of(2027, 7, 31));
        openYear.ouvrir();
        ReflectionTestUtils.setField(openYear, "id", 10L);
        when(years.findById(10L)).thenReturn(Optional.of(openYear));

        Cycle cycle = mock(Cycle.class);
        when(cycle.getId()).thenReturn(20L);
        when(cycle.getCode()).thenReturn("INGENIEUR");
        when(cycle.getLibelle()).thenReturn("Ingénieur");
        when(cycle.getEcole()).thenReturn(sji);

        Filiere filiere = mock(Filiere.class);
        when(filiere.getId()).thenReturn(30L);
        when(filiere.getLibelle()).thenReturn("Génie Logiciel");

        ing1 = mock(Classe.class);
        when(ing1.getId()).thenReturn(40L);
        when(ing1.getLibelle()).thenReturn("ING1-GL");
        when(ing1.getCycle()).thenReturn(cycle);
        when(ing1.resolvedFiliere()).thenReturn(filiere);
        when(ing1.getNiveau()).thenReturn((short) 1);
        when(classes.findById(40L)).thenReturn(Optional.of(ing1));

        activeRule = mock(ReglePassage.class);
        when(activeRule.getId()).thenReturn(50L);
        when(activeRule.getCode()).thenReturn("ING_N1_N2");
        when(activeRule.getVersion()).thenReturn(2);
        when(activeRule.getLibelle()).thenReturn("Annual credits >= 45");
        when(ruleResolver.findActiveRule(20L, 30L, (short) 1, 10L)).thenReturn(Optional.of(activeRule));

        officer = user(100L, "Gaëlle", "Officer", sji, true, Set.of(Permission.OPEN_DELIBERATION.name()));
        chair = user(101L, "Paul", "Président", sji, true,
            Set.of(Permission.DECIDE.name(), Permission.SET_THRESHOLD.name()));
        member1 = user(102L, "Judith", "Jury", sji, true, Set.of(Permission.DECIDE.name()));
        member2 = user(103L, "Marc", "Jury", sji, true, Set.of(Permission.DECIDE.name()));

        when(scope.contains(sji)).thenReturn(true);
        when(scope.contains(sjm)).thenReturn(false);
        when(scope.schoolIds()).thenReturn(Set.of(1L));

        when(deliberations.existsByAnneeAcademiqueIdAndClasseId(10L, 40L)).thenReturn(false);
        when(deliberations.save(any(Deliberation.class))).thenAnswer(call -> {
            Deliberation d = call.getArgument(0);
            if (d.getId() == null) {
                ReflectionTestUtils.setField(d, "id", 99L);
            }
            return d;
        });

        UserPrincipal principal = new UserPrincipal(100L, "officer", "pw", true, true,
            List.of("GESTIONNAIRE"), Set.of(Permission.OPEN_DELIBERATION.name()), 0, false);
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private Ecole school(long id, String code, String label) {
        Ecole e = mock(Ecole.class);
        when(e.getId()).thenReturn(id);
        when(e.getCode()).thenReturn(code);
        when(e.getLibelle()).thenReturn(label);
        when(e.isActif()).thenReturn(true);
        return e;
    }

    private Utilisateur user(long id, String first, String last, Ecole school, boolean active, Set<String> perms) {
        Role role = mock(Role.class);
        when(role.getCode()).thenReturn("ROLE_" + id);
        when(role.getPermissions()).thenReturn(perms);

        Utilisateur u = new Utilisateur();
        ReflectionTestUtils.setField(u, "id", id);
        u.setPrenom(first);
        u.setNom(last);
        u.setEmail(first.toLowerCase() + "@test.local");
        u.setActif(active);
        u.setRoles(Set.of(role));
        u.setEcoles(Set.of(school));
        when(users.findById(id)).thenReturn(Optional.of(u));
        return u;
    }

    @Test
    void opensSessionWithStatusOuverteActiveRuleAndJuryAndLogsAudit() {
        DeliberationResponse response = service.openSession(
            new OpenDeliberationRequest(10L, 40L, 101L, List.of(102L, 103L), "Initial jury"));

        assertEquals(99L, response.id());
        assertEquals(StatutDeliberation.OUVERTE, response.statut());
        assertEquals("ING1-GL", response.classeLibelle());
        assertEquals("ING_N1_N2", response.regle().code());
        assertEquals(2, response.regle().version());
        assertEquals(101L, response.president().utilisateurId());
        assertEquals(2, response.membres().size());
        verify(audit).logInSchool(eq(1L), eq("Deliberation"), eq(99L), eq("OPEN"), isNull(), any(), eq("Initial jury"));
    }

    @Test
    void refusesWhenAcademicYearIsNotOpen() {
        AnneeAcademique planned = AnneeAcademique.planifier("2027-2028",
            LocalDate.of(2027, 10, 1), LocalDate.of(2028, 7, 31));
        ReflectionTestUtils.setField(planned, "id", 11L);
        when(years.findById(11L)).thenReturn(Optional.of(planned));

        assertThrows(BusinessException.class, () -> service.openSession(
            new OpenDeliberationRequest(11L, 40L, 101L, List.of(102L), null)));
        verify(deliberations, never()).save(any());
    }

    @Test
    void refusesDuplicateSessionForSameCohortAndYear() {
        when(deliberations.existsByAnneeAcademiqueIdAndClasseId(10L, 40L)).thenReturn(true);

        assertThrows(ConflictException.class, () -> service.openSession(
            new OpenDeliberationRequest(10L, 40L, 101L, List.of(102L), null)));
        verify(deliberations, never()).save(any());
    }

    @Test
    void refusesWhenNoActiveRuleExistsForCohort() {
        when(ruleResolver.findActiveRule(20L, 30L, (short) 1, 10L)).thenReturn(Optional.empty());

        assertThrows(BusinessException.class, () -> service.openSession(
            new OpenDeliberationRequest(10L, 40L, 101L, List.of(102L), null)));
        verify(deliberations, never()).save(any());
    }

    @Test
    void refusesCohortFromAnotherSchool() {
        Cycle otherCycle = mock(Cycle.class);
        when(otherCycle.getEcole()).thenReturn(sjm);
        Classe otherClass = mock(Classe.class);
        when(otherClass.getCycle()).thenReturn(otherCycle);
        when(classes.findById(41L)).thenReturn(Optional.of(otherClass));

        assertThrows(NotFoundException.class, () -> service.openSession(
            new OpenDeliberationRequest(10L, 41L, 101L, List.of(102L), null)));
    }

    @Test
    void refusesChairAlsoListedAsMember() {
        assertThrows(BusinessException.class, () -> service.openSession(
            new OpenDeliberationRequest(10L, 40L, 101L, List.of(101L, 102L), null)));
    }

    @Test
    void refusesMemberWithoutDecidePermission() {
        user(104L, "Alain", "Auditor", sji, true, Set.of(Permission.VIEW_AUDIT.name()));

        assertThrows(BusinessException.class, () -> service.openSession(
            new OpenDeliberationRequest(10L, 40L, 101L, List.of(104L), null)));
    }

    @Test
    void refusesChairWithoutSetThresholdPermission() {
        assertThrows(BusinessException.class, () -> service.openSession(
            new OpenDeliberationRequest(10L, 40L, 102L, List.of(103L), null)));
    }

    @Test
    void refusesJuryUserFromAnotherSchool() {
        user(105L, "Joëlle", "OtherSchool", sjm, true, Set.of(Permission.DECIDE.name()));

        assertThrows(BusinessException.class, () -> service.openSession(
            new OpenDeliberationRequest(10L, 40L, 101L, List.of(105L), null)));
    }

    @Test
    void refusesDeactivatedJuryUser() {
        user(106L, "Old", "Member", sji, false, Set.of(Permission.DECIDE.name()));

        assertThrows(BusinessException.class, () -> service.openSession(
            new OpenDeliberationRequest(10L, 40L, 101L, List.of(106L), null)));
    }

    @Test
    void updatesJuryWhileOpenAndLogsAudit() {
        Deliberation existing = Deliberation.ouvrir(openYear, ing1, ing1.resolvedFiliere(), activeRule, officer, NOW);
        ReflectionTestUtils.setField(existing, "id", 99L);
        existing.replaceJury(chair, List.of(member1), officer, NOW);
        when(deliberations.findById(99L)).thenReturn(Optional.of(existing));

        DeliberationResponse updated = service.updateJury(99L,
            new UpdateJuryRequest(101L, List.of(102L, 103L), "Added second member"));

        assertEquals(2, updated.membres().size());
        verify(audit).logInSchool(eq(1L), eq("Deliberation"), eq(99L), eq("UPDATE_JURY"), any(), any(), eq("Added second member"));
    }

    @Test
    void refusesUpdatingJuryOnceSessionIsNoLongerOpen() {
        Deliberation existing = Deliberation.ouvrir(openYear, ing1, ing1.resolvedFiliere(), activeRule, officer, NOW);
        ReflectionTestUtils.setField(existing, "id", 99L);
        ReflectionTestUtils.setField(existing, "statut", StatutDeliberation.PRE_DELIBEREE);
        when(deliberations.findById(99L)).thenReturn(Optional.of(existing));

        assertThrows(BusinessException.class, () -> service.updateJury(99L,
            new UpdateJuryRequest(101L, List.of(102L), "Too late")));
        verify(audit, never()).logInSchool(any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void narrowsEligibleJuryToTargetCohortSchool() {
        when(users.findActiveInSchoolsWithPermission(Set.of(1L), Permission.DECIDE.name()))
            .thenReturn(List.of(chair, member1));

        var eligible = service.listEligibleJuryUsers(40L);

        assertEquals(2, eligible.size());
        verify(users).findActiveInSchoolsWithPermission(Set.of(1L), Permission.DECIDE.name());
    }

    @Test
    void refusesOpeningSessionInDeactivatedSchool() {
        when(sji.isActif()).thenReturn(false);

        assertThrows(BusinessException.class, () -> service.openSession(
            new OpenDeliberationRequest(10L, 40L, 101L, List.of(102L), null)));
    }
}
