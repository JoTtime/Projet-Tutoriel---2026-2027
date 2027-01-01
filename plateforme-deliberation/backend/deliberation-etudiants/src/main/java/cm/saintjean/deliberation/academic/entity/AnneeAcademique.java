package cm.saintjean.deliberation.academic.entity;

import cm.saintjean.deliberation.exception.BusinessException;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

/**
 * Academic year (UC-04), shared by every school, with its two semesters. Its life cycle only moves forward
 * (see {@link StatutAnnee}). Rules that need other years or other modules (one open year, unclosed
 * deliberations, unique label) are checked by AcademicYearService.
 */
@Entity
@Table(name = "annee_academique")
public class AnneeAcademique {

    public static final String LIBELLE_SEMESTRE_1 = "Semestre 1";
    public static final String LIBELLE_SEMESTRE_2 = "Semestre 2";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 20)
    private String libelle;

    @Column(name = "date_debut", nullable = false)
    private LocalDate dateDebut;

    @Column(name = "date_fin", nullable = false)
    private LocalDate dateFin;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 15)
    private StatutAnnee statut;

    @OneToMany(mappedBy = "anneeAcademique", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("rang ASC")
    private List<Semestre> semestres = new ArrayList<>();

    protected AnneeAcademique() {
    }

    /**
     * A new year, planned, with its two semesters. Default semester dates: semester 1 from the start of the year
     * to the end of February, semester 2 from 1 March to the end of the year; left empty when the year ends
     * before March (the administrator then sets them).
     */
    public static AnneeAcademique planifier(String libelle, LocalDate dateDebut, LocalDate dateFin) {
        AnneeAcademique annee = new AnneeAcademique();
        annee.libelle = libelle;
        annee.dateDebut = dateDebut;
        annee.dateFin = dateFin;
        annee.statut = StatutAnnee.PLANIFIEE;
        LocalDate finFevrier = YearMonth.of(dateFin.getYear(), 2).atEndOfMonth();
        LocalDate debutMars = finFevrier.plusDays(1);
        boolean datesParDefaut = dateDebut.isBefore(finFevrier) && debutMars.isBefore(dateFin);
        annee.semestres.add(new Semestre(annee, 1, LIBELLE_SEMESTRE_1,
            datesParDefaut ? dateDebut : null, datesParDefaut ? finFevrier : null));
        annee.semestres.add(new Semestre(annee, 2, LIBELLE_SEMESTRE_2,
            datesParDefaut ? debutMars : null, datesParDefaut ? dateFin : null));
        return annee;
    }

    /** Label and dates; only while the year is planned or open. */
    public void modifier(String libelle, LocalDate dateDebut, LocalDate dateFin) {
        verifierModifiable();
        this.libelle = libelle;
        this.dateDebut = dateDebut;
        this.dateFin = dateFin;
    }

    public void verifierModifiable() {
        if (!statut.isEditable()) {
            throw new BusinessException("The year " + libelle + " is " + statut + ": it can no longer be changed");
        }
    }

    /** PLANIFIEE to OUVERTE. The service first checks that no other year is open. */
    public void ouvrir() {
        if (statut != StatutAnnee.PLANIFIEE) {
            throw transitionRefusee(StatutAnnee.OUVERTE);
        }
        statut = StatutAnnee.OUVERTE;
    }

    /**
     * OUVERTE to CLOTUREE, or PLANIFIEE to CLOTUREE for a year already over on {@code aujourdHui} (past year,
     * loaded to import earlier results). The service first checks that all its deliberations are closed.
     */
    public void cloturer(LocalDate aujourdHui) {
        boolean anneePassee = statut == StatutAnnee.PLANIFIEE && dateFin.isBefore(aujourdHui);
        if (statut != StatutAnnee.OUVERTE && !anneePassee) {
            if (statut == StatutAnnee.PLANIFIEE) {
                throw new BusinessException("The year " + libelle + " is not over yet (it ends on " + dateFin
                    + "): open it first, a planned year can only be closed directly once it is over");
            }
            throw transitionRefusee(StatutAnnee.CLOTUREE);
        }
        statut = StatutAnnee.CLOTUREE;
    }

    /** CLOTUREE to ARCHIVEE: the year becomes read only for good. */
    public void archiver() {
        if (statut != StatutAnnee.CLOTUREE) {
            throw transitionRefusee(StatutAnnee.ARCHIVEE);
        }
        statut = StatutAnnee.ARCHIVEE;
    }

    private BusinessException transitionRefusee(StatutAnnee cible) {
        if (statut == cible) {
            return new BusinessException("The year " + libelle + " is already " + statut);
        }
        return new BusinessException("The year " + libelle + " is " + statut + ": it cannot become " + cible);
    }

    public Optional<Semestre> semestre(int rang) {
        return semestres.stream().filter(s -> s.getRang() == rang).findFirst();
    }

    public Long getId() {
        return id;
    }

    public String getLibelle() {
        return libelle;
    }

    public LocalDate getDateDebut() {
        return dateDebut;
    }

    public LocalDate getDateFin() {
        return dateFin;
    }

    public StatutAnnee getStatut() {
        return statut;
    }

    public List<Semestre> getSemestres() {
        return Collections.unmodifiableList(semestres);
    }
}
