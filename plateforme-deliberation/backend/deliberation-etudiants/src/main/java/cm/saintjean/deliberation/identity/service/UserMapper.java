package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.identity.dto.UserResponse;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class UserMapper {

    public UserResponse toResponse(Utilisateur user) {
        return new UserResponse(user.getId(), user.getLogin(), user.getNom(), user.getPrenom(),
            user.getEmail(), user.isActif(), user.roleCodes(), user.ecoleCodes(), user.getCreeLe(),
            user.getDerniereConnexion(), user.isDoitChangerMdp());
    }

    /** What is written in the audit journal: never the password hash. */
    public Map<String, Object> snapshot(Utilisateur user) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("login", user.getLogin());
        values.put("nom", user.getNom());
        values.put("prenom", user.getPrenom());
        values.put("email", user.getEmail());
        values.put("actif", user.isActif());
        values.put("roles", user.roleCodes());
        values.put("ecoles", user.ecoleCodes());
        return values;
    }
}
