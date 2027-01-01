package cm.saintjean.deliberation.academic.dto;

import java.util.LinkedHashMap;
import java.util.Map;

/** Counts of configuration items copied from a source school at creation time (PB-64). */
public record SchoolCopySummary(
    long cycles,
    long niveaux,
    long filieres,
    long specialites,
    long parametres,
    long regles,
    long roles) {

    public Map<String, Object> toMap() {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("cycles", cycles);
        map.put("niveaux", niveaux);
        map.put("filieres", filieres);
        map.put("specialites", specialites);
        map.put("parametres", parametres);
        map.put("regles", regles);
        map.put("roles", roles);
        return map;
    }
}
