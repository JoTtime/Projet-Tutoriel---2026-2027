package cm.saintjean.deliberation.identity.entity;

import cm.saintjean.deliberation.academic.entity.Ecole;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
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
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

@Entity
@Table(name = "role")
public class Role {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 30)
    private String code;

    @Column(nullable = false, length = 100)
    private String libelle;

    /** Permissions of the role (design, Table 7): data of the table role_permission, not code. */
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "role_permission", joinColumns = @JoinColumn(name = "role_id"))
    @Column(name = "permission", nullable = false, length = 40)
    private Set<String> permissions = new HashSet<>();

    /** Application this role works on (NFR-11). */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private ClientType client;

    /** Page of that application opened after sign-in. */
    @Column(name = "page_accueil", nullable = false, length = 100)
    private String pageAccueil;

    /** Menu entries in display order, separated by commas. */
    @Column(nullable = false, length = 255)
    private String menu;

    /** The smallest number comes first when an account has several roles. */
    @Column(nullable = false)
    private int priorite;

    /** A deactivated role gives no permission and can no longer be given to anyone (PB-63). */
    @Column(nullable = false)
    private boolean actif = true;

    /** School that owns the role; null when every school shares it. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ecole_id")
    private Ecole ecole;

    protected Role() {
    }

    /** A role created from the application. It has no menu of its own: the app builds it from the permissions. */
    public Role(String code, String libelle, Ecole ecole, ClientType client, String pageAccueil,
                Collection<String> permissions) {
        this.code = code;
        this.libelle = libelle;
        this.ecole = ecole;
        this.client = client;
        this.pageAccueil = pageAccueil;
        this.menu = "";
        this.priorite = 100;
        this.permissions = new HashSet<>(permissions);
    }

    /** Permissions the role really gives: none while it is deactivated. */
    public Set<String> getPermissions() {
        return actif ? permissions : Set.of();
    }

    /** Permissions ticked for the role, even while it is deactivated: for the page that manages the roles. */
    public Set<String> getTickedPermissions() {
        return permissions;
    }

    public void setTickedPermissions(Collection<String> ticked) {
        permissions.retainAll(ticked);
        permissions.addAll(ticked);
    }

    public boolean isActif() {
        return actif;
    }

    public void setActif(boolean actif) {
        this.actif = actif;
    }

    public Ecole getEcole() {
        return ecole;
    }

    public void setLibelle(String libelle) {
        this.libelle = libelle;
    }

    public ClientType getClient() {
        return client;
    }

    public String getPageAccueil() {
        return pageAccueil;
    }

    public List<String> getMenu() {
        return menu == null || menu.isBlank() ? List.of() : List.of(menu.split(","));
    }

    public int getPriorite() {
        return priorite;
    }

    public Long getId() {
        return id;
    }

    public String getCode() {
        return code;
    }

    public String getLibelle() {
        return libelle;
    }

    @Override
    public boolean equals(Object other) {
        if (this == other) {
            return true;
        }
        if (!(other instanceof Role role)) {
            return false;
        }
        return Objects.equals(getCode(), role.getCode());
    }

    @Override
    public int hashCode() {
        return Objects.hashCode(getCode());
    }
}
