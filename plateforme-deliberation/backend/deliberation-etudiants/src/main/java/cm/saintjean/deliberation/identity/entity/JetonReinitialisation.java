package cm.saintjean.deliberation.identity.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * Password reset token sent by e-mail ("Forgot password?"). Only the SHA-256 hash of the token is stored:
 * the token itself exists only in the e-mail. A token works once and for a short time.
 */
@Entity
@Table(name = "jeton_reinitialisation")
public class JetonReinitialisation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "utilisateur_id", nullable = false)
    private Utilisateur utilisateur;

    @Column(name = "jeton_hash", nullable = false, unique = true, length = 64)
    private String jetonHash;

    @Column(name = "cree_le", nullable = false)
    private Instant creeLe;

    @Column(name = "expire_le", nullable = false)
    private Instant expireLe;

    protected JetonReinitialisation() {
    }

    public JetonReinitialisation(Utilisateur utilisateur, String jetonHash, Instant creeLe, Instant expireLe) {
        this.utilisateur = utilisateur;
        this.jetonHash = jetonHash;
        this.creeLe = creeLe;
        this.expireLe = expireLe;
    }

    public boolean isUsable(Instant now) {
        return expireLe.isAfter(now);
    }

    public Utilisateur getUtilisateur() {
        return utilisateur;
    }

    public Instant getCreeLe() {
        return creeLe;
    }

    public Instant getExpireLe() {
        return expireLe;
    }
}
