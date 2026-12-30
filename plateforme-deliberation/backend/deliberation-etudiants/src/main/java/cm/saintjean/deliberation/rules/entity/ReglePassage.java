package cm.saintjean.deliberation.rules.entity;

import cm.saintjean.deliberation.academic.entity.AnneeAcademique;
import cm.saintjean.deliberation.academic.entity.Cycle;
import cm.saintjean.deliberation.academic.entity.Filiere;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * Versioned progression rule (regle_passage). Only read-only mapping is needed for PB-28;
 * full authoring/versioning CRUD belongs to PB-14 / PB-15.
 */
@Entity
@Table(name = "regle_passage")
public class ReglePassage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 40)
    private String code;

    @Column(nullable = false)
    private int version;

    @Column(nullable = false, length = 200)
    private String libelle;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "cycle_id", nullable = false)
    private Cycle cycle;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "filiere_id")
    private Filiere filiere;

    @Column(name = "niveau_depart", nullable = false)
    private short niveauDepart;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "annee_academique_id")
    private AnneeAcademique anneeAcademique;

    @Column(nullable = false)
    private boolean active;

    protected ReglePassage() {
    }

    public Long getId() {
        return id;
    }

    public String getCode() {
        return code;
    }

    public int getVersion() {
        return version;
    }

    public String getLibelle() {
        return libelle;
    }

    public Cycle getCycle() {
        return cycle;
    }

    public Filiere getFiliere() {
        return filiere;
    }

    public short getNiveauDepart() {
        return niveauDepart;
    }

    public AnneeAcademique getAnneeAcademique() {
        return anneeAcademique;
    }

    public boolean isActive() {
        return active;
    }
}
