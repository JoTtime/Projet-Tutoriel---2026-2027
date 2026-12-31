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

/**
 * A semester of the curriculum: every level has two (rank 1 and 2). Its number in the curriculum
 * (S1 to S10) is {@code 2 x (level number - 1) + rank}; see {@link #curriculumNumber()}.
 * Not to be confused with {@link Semestre}, which is one of the two semesters of an academic year.
 */
@Entity
@Table(name = "semestre_cursus")
public class SemestreCursus {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "niveau_id", nullable = false)
    private Niveau niveau;

    @Column(nullable = false)
    private short rang;

    @Column(nullable = false, length = 50)
    private String libelle;

    protected SemestreCursus() {
    }

    public SemestreCursus(Niveau niveau, int rang, String libelle) {
        this.niveau = niveau;
        this.rang = (short) rang;
        this.libelle = libelle;
    }

    public static int curriculumNumber(int levelNumber, int rank) {
        return 2 * (levelNumber - 1) + rank;
    }

    /** Default label of a curriculum semester: "S1", "S2", ... "S10". */
    public static String defaultLabel(int levelNumber, int rank) {
        return "S" + curriculumNumber(levelNumber, rank);
    }

    public int curriculumNumber() {
        return curriculumNumber(niveau.getNumero(), rang);
    }

    public void rename(String libelle) {
        this.libelle = libelle;
    }

    public Long getId() {
        return id;
    }

    public Niveau getNiveau() {
        return niveau;
    }

    public int getRang() {
        return rang;
    }

    public String getLibelle() {
        return libelle;
    }
}
