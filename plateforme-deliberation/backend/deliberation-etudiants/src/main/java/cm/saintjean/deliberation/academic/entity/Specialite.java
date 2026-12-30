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

/** Specialisation (spécialité) within a programme (filière). */
@Entity
@Table(name = "specialite")
public class Specialite {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "filiere_id", nullable = false)
    private Filiere filiere;

    @Column(nullable = false, length = 150)
    private String libelle;

    protected Specialite() {
    }

    public Specialite(Filiere filiere, String libelle) {
        this.filiere = filiere;
        this.libelle = libelle;
    }

    public void update(Filiere filiere, String libelle) {
        this.filiere = filiere;
        this.libelle = libelle;
    }

    public Long getId() {
        return id;
    }

    public Filiere getFiliere() {
        return filiere;
    }

    public String getLibelle() {
        return libelle;
    }
}
