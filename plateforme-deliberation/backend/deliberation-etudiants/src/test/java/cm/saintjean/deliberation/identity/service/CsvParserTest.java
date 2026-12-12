package cm.saintjean.deliberation.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import org.junit.jupiter.api.Test;

class CsvParserTest {

    @Test
    void detectsSemicolonDelimiter() {
        assertEquals(';', CsvParser.detectDelimiter("login;nom;prenom\na;b;c"));
    }

    @Test
    void detectsCommaDelimiter() {
        assertEquals(',', CsvParser.detectDelimiter("login,nom,prenom\na,b,c"));
    }

    @Test
    void parsesQuotedCellsAndWindowsLineBreaks() {
        List<List<String>> rows = CsvParser.parse("login;roles\r\nj.dupont;\"JURY;AUDITEUR\"\r\n", ';');
        assertEquals(2, rows.size());
        assertEquals(List.of("j.dupont", "JURY;AUDITEUR"), rows.get(1));
    }

    @Test
    void normalizesHeaders() {
        assertEquals("mot_de_passe", UserFileReader.normalize(" Mot de passe "));
        assertEquals("prenom", UserFileReader.normalize("Prénom"));
        assertEquals("president_du_jury", UserFileReader.normalize("Président du jury"));
    }
}
