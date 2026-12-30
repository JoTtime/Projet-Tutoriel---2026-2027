package cm.saintjean.deliberation.deliberation.entity;

import cm.saintjean.deliberation.identity.entity.Utilisateur;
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
import jakarta.persistence.Table;
import java.time.Instant;

/** Appointment of a jury user (chair or member) to a specific deliberation session. */
@Entity
@Table(name = "deliberation_jury")
public class DeliberationJury {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "deliberation_id", nullable = false)
    private Deliberation deliberation;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "utilisateur_id", nullable = false)
    private Utilisateur utilisateur;

    @Enumerated(EnumType.STRING)
    @Column(name = "role_jury", nullable = false, length = 15)
    private RoleJury roleJury;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "designe_par")
    private Utilisateur designePar;

    @Column(name = "designe_le", nullable = false, updatable = false)
    private Instant designeLe;

    protected DeliberationJury() {
    }

    public DeliberationJury(Deliberation deliberation,
                            Utilisateur utilisateur,
                            RoleJury roleJury,
                            Utilisateur designePar,
                            Instant designeLe) {
        this.deliberation = deliberation;
        this.utilisateur = utilisateur;
        this.roleJury = roleJury;
        this.designePar = designePar;
        this.designeLe = designeLe != null ? designeLe : Instant.now();
    }

    public Long getId() {
        return id;
    }

    public Deliberation getDeliberation() {
        return deliberation;
    }

    public Utilisateur getUtilisateur() {
        return utilisateur;
    }

    public RoleJury getRoleJury() {
        return roleJury;
    }

    public Utilisateur getDesignePar() {
        return designePar;
    }

    public Instant getDesigneLe() {
        return designeLe;
    }
}
