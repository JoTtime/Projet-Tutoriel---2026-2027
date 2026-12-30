package cm.saintjean.deliberation.rules.service;

import cm.saintjean.deliberation.rules.entity.ReglePassage;
import cm.saintjean.deliberation.rules.repository.ReglePassageRepository;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Resolves the active progression rule for a cohort (algorithm A6 findActiveRule, PB-29).
 * Precedence order (most specific first):
 * <ol>
 *   <li>programme (filière) + academic year</li>
 *   <li>programme (filière) + any year</li>
 *   <li>cycle + academic year</li>
 *   <li>cycle + any year</li>
 * </ol>
 */
@Service
public class ActiveRuleResolver {

    private final ReglePassageRepository rules;

    public ActiveRuleResolver(ReglePassageRepository rules) {
        this.rules = rules;
    }

    @Transactional(readOnly = true)
    public Optional<ReglePassage> findActiveRule(Long cycleId, Long filiereId, short niveau, Long anneeAcademiqueId) {
        List<ReglePassage> candidates = rules.findActiveCandidates(cycleId, niveau, filiereId, anneeAcademiqueId);
        return candidates.stream()
            .filter(ReglePassage::isActive)
            .min(Comparator
                .comparingInt(ActiveRuleResolver::specificityRank)
                .thenComparing(Comparator.comparingInt(ReglePassage::getVersion).reversed()));
    }

    private static int specificityRank(ReglePassage rule) {
        boolean hasFiliere = rule.getFiliere() != null;
        boolean hasYear = rule.getAnneeAcademique() != null;
        if (hasFiliere && hasYear) {
            return 0;
        }
        if (hasFiliere) {
            return 1;
        }
        if (hasYear) {
            return 2;
        }
        return 3;
    }
}
