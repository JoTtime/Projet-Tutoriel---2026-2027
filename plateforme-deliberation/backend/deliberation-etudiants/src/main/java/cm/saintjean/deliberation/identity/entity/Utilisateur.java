package cm.saintjean.deliberation.identity.entity;

import cm.saintjean.deliberation.academic.entity.Ecole;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.hibernate.annotations.BatchSize;

@Entity
@Table(name = "utilisateur")
public class Utilisateur {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 60)
    private String login;

    /** BCrypt hash, never the clear password. */
    @Column(name = "mot_de_passe", nullable = false, length = 100)
    private String motDePasse;

    @Column(nullable = false, length = 100)
    private String nom;

    @Column(nullable = false, length = 100)
    private String prenom;

    @Column(length = 150)
    private String email;

    @Column(nullable = false)
    private boolean actif = true;

    @Column(name = "cree_le", nullable = false, updatable = false)
    private Instant creeLe;

    @Column(name = "tentatives_echouees", nullable = false)
    private int tentativesEchouees;

    @Column(name = "verrouille_jusqua")
    private Instant verrouilleJusqua;

    @Column(name = "derniere_connexion")
    private Instant derniereConnexion;

    @Column(name = "doit_changer_mdp", nullable = false)
    private boolean doitChangerMdp;

    /** Raised when the password changes: the tokens issued before carry the old value and stop working. */
    @Column(name = "version_jeton", nullable = false)
    private int versionJeton;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "utilisateur_role",
        joinColumns = @JoinColumn(name = "utilisateur_id"),
        inverseJoinColumns = @JoinColumn(name = "role_id"))
    @BatchSize(size = 50)
    private Set<Role> roles = new HashSet<>();

    /** Schools the person belongs to. */
    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "utilisateur_ecole",
        joinColumns = @JoinColumn(name = "utilisateur_id"),
        inverseJoinColumns = @JoinColumn(name = "ecole_id"))
    @BatchSize(size = 50)
    private Set<Ecole> ecoles = new HashSet<>();

    @PrePersist
    void onCreate() {
        if (creeLe == null) {
            creeLe = Instant.now();
        }
    }

    public boolean isLocked(Instant now) {
        return verrouilleJusqua != null && verrouilleJusqua.isAfter(now);
    }

    /** True when the account has no school affiliation or at least one of its schools is active (PB-64). */
    public boolean isInActiveSchool() {
        return ecoles.isEmpty() || ecoles.stream().anyMatch(Ecole::isActif);
    }

    /** Role codes sorted alphabetically (stable output for the API). */
    public List<String> roleCodes() {
        return roles.stream().map(Role::getCode).sorted().toList();
    }

    /** School codes sorted alphabetically (stable output for the API). */
    public List<String> ecoleCodes() {
        return ecoles.stream().map(Ecole::getCode).sorted().toList();
    }

    public int getVersionJeton() {
        return versionJeton;
    }

    /** Closes every session of the user: all tokens issued so far are refused from now on. */
    public void invalidateTokens() {
        this.versionJeton++;
    }

    public Long getId() {
        return id;
    }

    public String getLogin() {
        return login;
    }

    public void setLogin(String login) {
        this.login = login;
    }

    public String getMotDePasse() {
        return motDePasse;
    }

    public void setMotDePasse(String motDePasse) {
        this.motDePasse = motDePasse;
    }

    public String getNom() {
        return nom;
    }

    public void setNom(String nom) {
        this.nom = nom;
    }

    public String getPrenom() {
        return prenom;
    }

    public void setPrenom(String prenom) {
        this.prenom = prenom;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public boolean isActif() {
        return actif;
    }

    public void setActif(boolean actif) {
        this.actif = actif;
    }

    public Instant getCreeLe() {
        return creeLe;
    }

    public int getTentativesEchouees() {
        return tentativesEchouees;
    }

    public void setTentativesEchouees(int tentativesEchouees) {
        this.tentativesEchouees = tentativesEchouees;
    }

    public Instant getVerrouilleJusqua() {
        return verrouilleJusqua;
    }

    public void setVerrouilleJusqua(Instant verrouilleJusqua) {
        this.verrouilleJusqua = verrouilleJusqua;
    }

    public Instant getDerniereConnexion() {
        return derniereConnexion;
    }

    public void setDerniereConnexion(Instant derniereConnexion) {
        this.derniereConnexion = derniereConnexion;
    }

    public boolean isDoitChangerMdp() {
        return doitChangerMdp;
    }

    public void setDoitChangerMdp(boolean doitChangerMdp) {
        this.doitChangerMdp = doitChangerMdp;
    }

    public Set<Role> getRoles() {
        return roles;
    }

    public void setRoles(Set<Role> roles) {
        this.roles = roles;
    }

    public Set<Ecole> getEcoles() {
        return ecoles;
    }

    public void setEcoles(Set<Ecole> ecoles) {
        this.ecoles = ecoles;
    }
}
