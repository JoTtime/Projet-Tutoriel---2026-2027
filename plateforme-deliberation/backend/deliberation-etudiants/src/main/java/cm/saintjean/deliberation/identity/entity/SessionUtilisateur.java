package cm.saintjean.deliberation.identity.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * One sign-in (PB-07, design M1 class Session). Its id travels in the token ("sid"): a token is accepted
 * only while its session is open, so signing out really ends it on the server. The session also ends
 * after a period without activity, and at the latest when the token expires (8 h web, 12 h mobile).
 */
@Entity
@Table(name = "session_utilisateur")
public class SessionUtilisateur {

    /** Why a session ended. */
    public enum MotifFin {
        /** The person signed out. */
        DECONNEXION,
        /** No activity for longer than the configured delay. */
        INACTIVITE,
        /** The password changed (by the person, a reset link or an administrator). */
        MOT_DE_PASSE,
        /** The same device signed in again: its new session replaces this one (V12). */
        REMPLACEE
    }

    /** Last activity is written at most this often, not on every request. */
    private static final Duration ACTIVITY_WRITE_INTERVAL = Duration.ofSeconds(30);

    @Id
    private UUID id;

    @Column(name = "utilisateur_id", nullable = false, updatable = false)
    private Long utilisateurId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10, updatable = false)
    private ClientType client;

    @Column(name = "cree_le", nullable = false, updatable = false)
    private Instant creeLe;

    @Column(name = "derniere_activite", nullable = false)
    private Instant derniereActivite;

    @Column(name = "expire_le", nullable = false, updatable = false)
    private Instant expireLe;

    @Column(name = "terminee_le")
    private Instant termineeLe;

    @Enumerated(EnumType.STRING)
    @Column(name = "motif_fin", length = 20)
    private MotifFin motifFin;

    /** Random id the app keeps on the device (V12): the same device may sign in again, another one may not. */
    @Column(length = 64, updatable = false)
    private String appareil;

    protected SessionUtilisateur() {
    }

    public SessionUtilisateur(Long utilisateurId, ClientType client, Instant creeLe, Duration duree) {
        this(utilisateurId, client, null, creeLe, duree);
    }

    public SessionUtilisateur(Long utilisateurId, ClientType client, String appareil, Instant creeLe, Duration duree) {
        this.id = UUID.randomUUID();
        this.utilisateurId = utilisateurId;
        this.client = client;
        this.appareil = appareil;
        this.creeLe = creeLe;
        this.derniereActivite = creeLe;
        this.expireLe = creeLe.plus(duree);
    }

    /** True when the session was opened on that device. A session without device (opened before V12) matches none. */
    public boolean memeAppareil(String other) {
        return appareil != null && appareil.equals(other);
    }

    /** Open, not past its end, and used recently enough (design: estValide). */
    public boolean estValide(Instant now, Duration delaiInactivite) {
        return termineeLe == null && now.isBefore(expireLe) && !estInactive(now, delaiInactivite);
    }

    public boolean estInactive(Instant now, Duration delaiInactivite) {
        return now.isAfter(derniereActivite.plus(delaiInactivite));
    }

    public boolean estTerminee() {
        return termineeLe != null;
    }

    /** Ends the session (design: terminer). Ending an ended session changes nothing. */
    public void terminer(Instant now, MotifFin motif) {
        if (termineeLe == null) {
            termineeLe = now;
            motifFin = motif;
        }
    }

    /** Notes that the session was used now (written at most every 30 seconds). */
    public void noterActivite(Instant now) {
        if (now.isAfter(derniereActivite.plus(ACTIVITY_WRITE_INTERVAL))) {
            derniereActivite = now;
        }
    }

    public UUID getId() {
        return id;
    }

    public Long getUtilisateurId() {
        return utilisateurId;
    }

    public ClientType getClient() {
        return client;
    }

    public Instant getCreeLe() {
        return creeLe;
    }

    public Instant getDerniereActivite() {
        return derniereActivite;
    }

    public Instant getExpireLe() {
        return expireLe;
    }

    public Instant getTermineeLe() {
        return termineeLe;
    }

    public MotifFin getMotifFin() {
        return motifFin;
    }

    public String getAppareil() {
        return appareil;
    }
}
