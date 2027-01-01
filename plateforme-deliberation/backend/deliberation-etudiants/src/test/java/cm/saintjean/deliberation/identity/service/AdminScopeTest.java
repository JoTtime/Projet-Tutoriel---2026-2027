package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.security.UserPrincipal;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

/** PB-64: "manages every school" follows the number of schools in the database, whatever that number is. */
class AdminScopeTest {

    private final UtilisateurRepository users = mock(UtilisateurRepository.class);
    private final EcoleRepository schools = mock(EcoleRepository.class);
    private final AdminScope scope = new AdminScope(users, schools);
    private final Utilisateur person = mock(Utilisateur.class);

    @BeforeEach
    void setUp() {
        UserPrincipal principal = new UserPrincipal(7L, "someone", "hash", true, true, List.of("ANY"), List.of(), 0, false);
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        when(users.findById(7L)).thenReturn(Optional.of(person));
        Set<Ecole> own = new HashSet<>(List.of(school(1L), school(2L)));
        when(person.getEcoles()).thenReturn(own);
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void anAccountWithAllTheSchoolsManagesEverySchool() {
        when(schools.count()).thenReturn(2L);
        assertTrue(scope.managesEverySchool());
        assertDoesNotThrow(() -> scope.assertManagesEverySchool("This"));
    }

    @Test
    void itNoLongerDoesWhenAThirdSchoolItDoesNotHaveExists() {
        when(schools.count()).thenReturn(3L);
        assertFalse(scope.managesEverySchool());
        assertThrows(BusinessException.class, () -> scope.assertManagesEverySchool("This"));
    }

    private static Ecole school(long id) {
        Ecole school = mock(Ecole.class);
        when(school.getId()).thenReturn(id);
        return school;
    }
}
