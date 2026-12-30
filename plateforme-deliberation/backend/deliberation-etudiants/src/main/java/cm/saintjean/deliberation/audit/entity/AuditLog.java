package cm.saintjean.deliberation.audit.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Map;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** One line of the append-only audit journal (UPDATE and DELETE are blocked by a database trigger). */
@Entity
@Immutable
@Table(name = "audit_log")
public class AuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 60)
    private String entite;

    @Column(name = "entite_id")
    private Long entiteId;

    @Column(nullable = false, length = 20)
    private String action;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "ancienne_valeur", columnDefinition = "jsonb")
    private Map<String, Object> ancienneValeur;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "nouvelle_valeur", columnDefinition = "jsonb")
    private Map<String, Object> nouvelleValeur;

    @Column(length = 1000)
    private String motif;

    @Column(name = "utilisateur_id")
    private Long utilisateurId;

    @Column(name = "adresse_ip", length = 45)
    private String adresseIp;

    @Column(name = "cree_le", nullable = false, updatable = false)
    private Instant creeLe;

    /** School scope of the audited action (null for platform-wide events). */
    @Column(name = "ecole_id")
    private Long ecoleId;

    protected AuditLog() {
    }

    public AuditLog(String entite, Long entiteId, String action, Map<String, Object> ancienneValeur,
                    Map<String, Object> nouvelleValeur, String motif, Long utilisateurId, String adresseIp) {
        this(entite, entiteId, action, ancienneValeur, nouvelleValeur, motif, utilisateurId, adresseIp, null);
    }

    public AuditLog(String entite, Long entiteId, String action, Map<String, Object> ancienneValeur,
                    Map<String, Object> nouvelleValeur, String motif, Long utilisateurId, String adresseIp,
                    Long ecoleId) {
        this.entite = entite;
        this.entiteId = entiteId;
        this.action = action;
        this.ancienneValeur = ancienneValeur;
        this.nouvelleValeur = nouvelleValeur;
        this.motif = motif;
        this.utilisateurId = utilisateurId;
        this.adresseIp = adresseIp;
        this.ecoleId = ecoleId;
    }

    @PrePersist
    void onCreate() {
        if (creeLe == null) {
            creeLe = Instant.now();
        }
    }

    public Long getId() {
        return id;
    }

    public String getEntite() {
        return entite;
    }

    public Long getEntiteId() {
        return entiteId;
    }

    public String getAction() {
        return action;
    }

    public Map<String, Object> getAncienneValeur() {
        return ancienneValeur;
    }

    public Map<String, Object> getNouvelleValeur() {
        return nouvelleValeur;
    }

    public String getMotif() {
        return motif;
    }

    public Long getUtilisateurId() {
        return utilisateurId;
    }

    public String getAdresseIp() {
        return adresseIp;
    }

    public Instant getCreeLe() {
        return creeLe;
    }

    public Long getEcoleId() {
        return ecoleId;
    }
}
