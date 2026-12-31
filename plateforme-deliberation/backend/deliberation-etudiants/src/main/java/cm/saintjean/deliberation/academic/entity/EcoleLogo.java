package cm.saintjean.deliberation.academic.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.Base64;

/** Logo of a school, kept apart from {@link Ecole} so that it is not read on every request. */
@Entity
@Table(name = "ecole_logo")
public class EcoleLogo {

    @Id
    @Column(name = "ecole_id")
    private Long ecoleId;

    @Column(nullable = false, length = 20)
    private String type;

    @Column(nullable = false)
    private byte[] contenu;

    protected EcoleLogo() {
    }

    public EcoleLogo(Long ecoleId, String type, byte[] contenu) {
        this.ecoleId = ecoleId;
        this.type = type;
        this.contenu = contenu.clone();
    }

    public Long getEcoleId() {
        return ecoleId;
    }

    public String getType() {
        return type;
    }

    public int getSize() {
        return contenu.length;
    }

    /** The picture as an address a page can show without another request. */
    public String toDataUrl() {
        return "data:" + type + ";base64," + Base64.getEncoder().encodeToString(contenu);
    }
}
