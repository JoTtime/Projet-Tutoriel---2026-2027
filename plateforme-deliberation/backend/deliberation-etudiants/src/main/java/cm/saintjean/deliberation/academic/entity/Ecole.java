package cm.saintjean.deliberation.academic.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** A school that uses the platform. Schools are data: they are created and configured from the application (PB-64). */
@Entity
@Table(name = "ecole")
public class Ecole {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 10)
    private String code;

    @Column(nullable = false, length = 150)
    private String libelle;

    /** A deactivated school keeps all its data, but its people can no longer sign in. */
    @Column(nullable = false)
    private boolean actif = true;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private SchoolColor couleur = SchoolColor.BLUE;

    /** Domain of the addresses of the school, without the "@"; null when the school has none of its own. */
    @Column(name = "domaine_email", length = 100)
    private String domaineEmail;

    @Column(length = 150)
    private String email;

    @Column(length = 30)
    private String telephone;

    @Column(length = 200)
    private String adresse;

    protected Ecole() {
    }

    public Ecole(String code, String libelle) {
        this.code = code;
        this.libelle = libelle;
    }

    public void rename(String code, String libelle) {
        this.code = code;
        this.libelle = libelle;
    }

    public void setContacts(String email, String telephone, String adresse) {
        this.email = email;
        this.telephone = telephone;
        this.adresse = adresse;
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

    public boolean isActif() {
        return actif;
    }

    public void setActif(boolean actif) {
        this.actif = actif;
    }

    public SchoolColor getCouleur() {
        return couleur;
    }

    public void setCouleur(SchoolColor couleur) {
        this.couleur = couleur;
    }

    public String getDomaineEmail() {
        return domaineEmail;
    }

    public void setDomaineEmail(String domaineEmail) {
        this.domaineEmail = domaineEmail;
    }

    public String getEmail() {
        return email;
    }

    public String getTelephone() {
        return telephone;
    }

    public String getAdresse() {
        return adresse;
    }
}
