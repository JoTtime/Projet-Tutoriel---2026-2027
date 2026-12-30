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

/** Programme / track (filière) belonging to a school. */
@Entity
@Table(name = "filiere")
public class Filiere {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "ecole_id", nullable = false)
    private Ecole ecole;

    @Column(nullable = false, length = 150)
    private String libelle;

    protected Filiere() {
    }

    public Filiere(Ecole ecole, String libelle) {
        this.ecole = ecole;
        this.libelle = libelle;
    }

    public void rename(String libelle) {
        this.libelle = libelle;
    }

    public Long getId() {
        return id;
    }

    public Ecole getEcole() {
        return ecole;
    }

    public String getLibelle() {
        return libelle;
    }
}
