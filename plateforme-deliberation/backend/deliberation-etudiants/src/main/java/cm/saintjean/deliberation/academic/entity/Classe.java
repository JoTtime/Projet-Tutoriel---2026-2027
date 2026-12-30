package cm.saintjean.deliberation.academic.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** Class group (cohort) within a cycle, level, programme (filière) and optional specialisation. */
@Entity
@Table(name = "classe")
public class Classe {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 100)
    private String libelle;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "specialite_id")
    private Specialite specialite;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "filiere_id")
    private Filiere filiere;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "cycle_id", nullable = false)
    private Cycle cycle;

    @Column(nullable = false)
    private short niveau;

    protected Classe() {
    }

    public Classe(String libelle, Cycle cycle, Filiere filiere, Specialite specialite, short niveau) {
        this.libelle = libelle;
        this.cycle = cycle;
        this.filiere = filiere;
        this.specialite = specialite;
        this.niveau = niveau;
    }

    public void update(String libelle, Cycle cycle, Filiere filiere, Specialite specialite, short niveau) {
        this.libelle = libelle;
        this.cycle = cycle;
        this.filiere = filiere;
        this.specialite = specialite;
        this.niveau = niveau;
    }

    /** Resolves the programme (direct filiere_id, or fallback through specialite). */
    public Filiere resolvedFiliere() {
        if (filiere != null) {
            return filiere;
        }
        return specialite != null ? specialite.getFiliere() : null;
    }

    public Long getId() {
        return id;
    }

    public String getLibelle() {
        return libelle;
    }

    public Specialite getSpecialite() {
        return specialite;
    }

    public Filiere getFiliere() {
        return filiere;
    }

    public Cycle getCycle() {
        return cycle;
    }

    public short getNiveau() {
        return niveau;
    }
}
