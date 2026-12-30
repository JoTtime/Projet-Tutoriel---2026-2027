package cm.saintjean.deliberation.deliberation.entity;

import cm.saintjean.deliberation.academic.entity.AnneeAcademique;
import cm.saintjean.deliberation.academic.entity.Classe;
import cm.saintjean.deliberation.academic.entity.Cycle;
import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.academic.entity.Filiere;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.rules.entity.ReglePassage;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Deliberation session for one class group (cohort) in an academic year (PB-28, UC-13).
 * Starts in status OUVERTE linked to the active progression rule version and its appointed jury.
 */
@Entity
@Table(name = "deliberation")
public class Deliberation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "ecole_id", nullable = false)
    private Ecole ecole;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "annee_academique_id", nullable = false)
    private AnneeAcademique anneeAcademique;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "filiere_id", nullable = false)
    private Filiere filiere;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "cycle_id", nullable = false)
    private Cycle cycle;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "classe_id")
    private Classe classe;

    @Column(nullable = false)
    private short niveau;

    @Column(name = "marge_credits", nullable = false)
    private short margeCredits = 0;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private StatutDeliberation statut = StatutDeliberation.OUVERTE;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "regle_passage_id")
    private ReglePassage reglePassage;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cree_par")
    private Utilisateur creePar;

    @Column(name = "cree_le", nullable = false, updatable = false)
    private Instant creeLe;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "validee_par")
    private Utilisateur valideePar;

    @Column(name = "validee_le")
    private Instant valideeLe;

    @Column(name = "cloturee_le")
    private Instant clotureeLe;

    @OneToMany(mappedBy = "deliberation", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<DeliberationJury> jury = new ArrayList<>();

    protected Deliberation() {
    }

    /** Creates a new deliberation session in status OUVERTE linked to the resolved active rule. */
    public static Deliberation ouvrir(AnneeAcademique anneeAcademique,
                                      Classe classe,
                                      Filiere filiere,
                                      ReglePassage reglePassage,
                                      Utilisateur creePar,
                                      Instant maintenant) {
        Deliberation session = new Deliberation();
        session.ecole = classe.getCycle().getEcole();
        session.anneeAcademique = anneeAcademique;
        session.classe = classe;
        session.cycle = classe.getCycle();
        session.filiere = filiere;
        session.niveau = classe.getNiveau();
        session.statut = StatutDeliberation.OUVERTE;
        session.reglePassage = reglePassage;
        session.creePar = creePar;
        session.creeLe = maintenant;
        return session;
    }

    @PrePersist
    void onCreate() {
        if (creeLe == null) {
            creeLe = Instant.now();
        }
    }

    /** Replaces the session jury (only allowed while the session is OUVERTE). */
    public void replaceJury(Utilisateur chair, List<Utilisateur> members, Utilisateur appointedBy, Instant at) {
        if (!statut.allowsJuryChange()) {
            throw new BusinessException("Jury can only be modified while the session is OUVERTE (current status: "
                + statut + ")");
        }
        jury.clear();
        jury.add(new DeliberationJury(this, chair, RoleJury.PRESIDENT, appointedBy, at));
        for (Utilisateur member : members) {
            jury.add(new DeliberationJury(this, member, RoleJury.MEMBRE, appointedBy, at));
        }
    }

    public Long getId() {
        return id;
    }

    public Ecole getEcole() {
        return ecole;
    }

    public AnneeAcademique getAnneeAcademique() {
        return anneeAcademique;
    }

    public Filiere getFiliere() {
        return filiere;
    }

    public Cycle getCycle() {
        return cycle;
    }

    public Classe getClasse() {
        return classe;
    }

    public short getNiveau() {
        return niveau;
    }

    public short getMargeCredits() {
        return margeCredits;
    }

    public StatutDeliberation getStatut() {
        return statut;
    }

    public ReglePassage getReglePassage() {
        return reglePassage;
    }

    public Utilisateur getCreePar() {
        return creePar;
    }

    public Instant getCreeLe() {
        return creeLe;
    }

    public Utilisateur getValideePar() {
        return valideePar;
    }

    public Instant getValideeLe() {
        return valideeLe;
    }

    public Instant getClotureeLe() {
        return clotureeLe;
    }

    public List<DeliberationJury> getJury() {
        return Collections.unmodifiableList(jury);
    }
}
