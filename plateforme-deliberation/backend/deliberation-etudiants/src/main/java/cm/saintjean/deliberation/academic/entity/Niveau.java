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

/** Configurable academic level belonging to a school (e.g., 1 = Level 1, 2 = Level 2). */
@Entity
@Table(name = "niveau")
public class Niveau {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "ecole_id", nullable = false)
    private Ecole ecole;

    @Column(nullable = false)
    private short numero;

    @Column(nullable = false, length = 100)
    private String libelle;

    protected Niveau() {
    }

    public Niveau(Ecole ecole, short numero, String libelle) {
        this.ecole = ecole;
        this.numero = numero;
        this.libelle = libelle;
    }

    public void update(short numero, String libelle) {
        this.numero = numero;
        this.libelle = libelle;
    }

    public Long getId() {
        return id;
    }

    public Ecole getEcole() {
        return ecole;
    }

    public short getNumero() {
        return numero;
    }

    public String getLibelle() {
        return libelle;
    }
}
