package cm.saintjean.deliberation.rules.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.entity.AnneeAcademique;
import cm.saintjean.deliberation.academic.entity.Cycle;
import cm.saintjean.deliberation.academic.entity.Filiere;
import cm.saintjean.deliberation.rules.entity.ReglePassage;
import cm.saintjean.deliberation.rules.repository.ReglePassageRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

/** Active rule resolution precedence (A6 findActiveRule, PB-29). */
class ActiveRuleResolverTest {

    private ReglePassageRepository repository;
    private ActiveRuleResolver resolver;

    @BeforeEach
    void setUp() {
        repository = mock(ReglePassageRepository.class);
        resolver = new ActiveRuleResolver(repository);
    }

    private ReglePassage rule(long id, String code, int version, boolean active,
                              Filiere filiere, AnneeAcademique year) {
        ReglePassage r = mock(ReglePassage.class);
        when(r.getId()).thenReturn(id);
        when(r.getCode()).thenReturn(code);
        when(r.getVersion()).thenReturn(version);
        when(r.isActive()).thenReturn(active);
        when(r.getFiliere()).thenReturn(filiere);
        when(r.getAnneeAcademique()).thenReturn(year);
        return r;
    }

    @Test
    void picksMostSpecificActiveRuleByFiliereAndYear() {
        Filiere filiere = mock(Filiere.class);
        AnneeAcademique year = mock(AnneeAcademique.class);

        ReglePassage cycleOnly = rule(1L, "ING_N1", 1, true, null, null);
        ReglePassage cycleAndYear = rule(2L, "ING_N1_2026", 1, true, null, year);
        ReglePassage filiereOnly = rule(3L, "GL_N1", 1, true, filiere, null);
        ReglePassage exact = rule(4L, "GL_N1_2026", 1, true, filiere, year);

        when(repository.findActiveCandidates(10L, (short) 1, 20L, 30L))
            .thenReturn(List.of(cycleOnly, cycleAndYear, filiereOnly, exact));

        Optional<ReglePassage> resolved = resolver.findActiveRule(10L, 20L, (short) 1, 30L);

        assertTrue(resolved.isPresent());
        assertEquals(4L, resolved.get().getId());
    }

    @Test
    void fallsBackFromFiliereOnlyToCycleAndYearToCycleOnly() {
        Filiere filiere = mock(Filiere.class);
        AnneeAcademique year = mock(AnneeAcademique.class);

        ReglePassage cycleOnly = rule(1L, "ING_N1", 1, true, null, null);
        ReglePassage cycleAndYear = rule(2L, "ING_N1_2026", 1, true, null, year);
        ReglePassage filiereOnly = rule(3L, "GL_N1", 1, true, filiere, null);

        when(repository.findActiveCandidates(10L, (short) 1, 20L, 30L))
            .thenReturn(List.of(cycleOnly, cycleAndYear, filiereOnly));
        assertEquals(3L, resolver.findActiveRule(10L, 20L, (short) 1, 30L).orElseThrow().getId());

        when(repository.findActiveCandidates(10L, (short) 1, 20L, 30L))
            .thenReturn(List.of(cycleOnly, cycleAndYear));
        assertEquals(2L, resolver.findActiveRule(10L, 20L, (short) 1, 30L).orElseThrow().getId());

        when(repository.findActiveCandidates(10L, (short) 1, 20L, 30L))
            .thenReturn(List.of(cycleOnly));
        assertEquals(1L, resolver.findActiveRule(10L, 20L, (short) 1, 30L).orElseThrow().getId());
    }

    @Test
    void ignoresInactiveRulesAndReturnsEmptyWhenNoneActive() {
        Cycle ignored = mock(Cycle.class);
        ReflectionTestUtils.setField(ignored, "id", 10L);
        ReglePassage inactive = rule(5L, "ING_N1", 2, false, null, null);
        when(repository.findActiveCandidates(10L, (short) 1, 20L, 30L)).thenReturn(List.of(inactive));

        assertTrue(resolver.findActiveRule(10L, 20L, (short) 1, 30L).isEmpty());
    }
}
