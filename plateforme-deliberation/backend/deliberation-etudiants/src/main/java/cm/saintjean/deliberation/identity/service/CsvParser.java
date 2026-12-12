package cm.saintjean.deliberation.identity.service;

import java.util.ArrayList;
import java.util.List;

/** Small CSV reader: quoted cells, doubled quotes, line breaks inside quotes, comma / semicolon / tab. */
final class CsvParser {

    private CsvParser() {
    }

    /** Guesses the delimiter from the first non-blank line (French Excel exports use ";"). */
    static char detectDelimiter(String text) {
        String firstLine = "";
        for (String line : normalizeLineBreaks(text).split("\n", -1)) {
            if (!line.isBlank()) {
                firstLine = line;
                break;
            }
        }
        int commas = count(firstLine, ',');
        int semicolons = count(firstLine, ';');
        int tabs = count(firstLine, '\t');
        char best = ',';
        int max = commas;
        if (semicolons > max) {
            best = ';';
            max = semicolons;
        }
        if (tabs > max) {
            best = '\t';
        }
        return best;
    }

    /** Returns every record of the text, blank lines included (so row numbers match the file). */
    static List<List<String>> parse(String text, char delimiter) {
        String content = normalizeLineBreaks(text);
        List<List<String>> rows = new ArrayList<>();
        List<String> row = new ArrayList<>();
        StringBuilder cell = new StringBuilder();
        boolean inQuotes = false;

        for (int i = 0; i < content.length(); i++) {
            char c = content.charAt(i);
            if (inQuotes) {
                if (c == '"') {
                    if (i + 1 < content.length() && content.charAt(i + 1) == '"') {
                        cell.append('"');
                        i++;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    cell.append(c);
                }
            } else if (c == '"') {
                inQuotes = true;
            } else if (c == delimiter) {
                row.add(cell.toString());
                cell.setLength(0);
            } else if (c == '\n') {
                row.add(cell.toString());
                cell.setLength(0);
                rows.add(row);
                row = new ArrayList<>();
            } else {
                cell.append(c);
            }
        }
        if (cell.length() > 0 || !row.isEmpty()) {
            row.add(cell.toString());
            rows.add(row);
        }
        return rows;
    }

    private static String normalizeLineBreaks(String text) {
        return text.replace("\r\n", "\n").replace('\r', '\n');
    }

    private static int count(String text, char target) {
        int total = 0;
        for (int i = 0; i < text.length(); i++) {
            if (text.charAt(i) == target) {
                total++;
            }
        }
        return total;
    }
}
