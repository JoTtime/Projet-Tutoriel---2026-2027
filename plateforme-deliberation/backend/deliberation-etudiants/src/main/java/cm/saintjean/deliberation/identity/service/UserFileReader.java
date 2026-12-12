package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.exception.BusinessException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.FormulaEvaluator;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.springframework.web.multipart.MultipartFile;

/**
 * Reads a CSV or Excel file of users into rows keyed by canonical column names
 * (login, nom, prenom, email, roles, ecoles). Header names are accepted in French or English,
 * with or without accents or capitals.
 */
final class UserFileReader {

    static final int MAX_ROWS = 1000;
    /** Besides these, the file needs an "email" column (a separate "login" column stays optional). */
    static final List<String> REQUIRED_COLUMNS = List.of("nom", "prenom", "roles", "ecoles");

    private static final Map<String, String> ALIASES = Map.ofEntries(
        Map.entry("login", "login"), Map.entry("username", "login"),
        Map.entry("identifiant", "login"), Map.entry("user", "login"),
        Map.entry("nom", "nom"), Map.entry("last_name", "nom"), Map.entry("lastname", "nom"),
        Map.entry("surname", "nom"), Map.entry("name", "nom"),
        Map.entry("prenom", "prenom"), Map.entry("first_name", "prenom"),
        Map.entry("firstname", "prenom"), Map.entry("given_name", "prenom"),
        Map.entry("email", "email"), Map.entry("e_mail", "email"),
        Map.entry("mail", "email"), Map.entry("courriel", "email"),
        Map.entry("school", "ecoles"), Map.entry("schools", "ecoles"),
        Map.entry("ecole", "ecoles"), Map.entry("ecoles", "ecoles"),
        Map.entry("role", "roles"), Map.entry("roles", "roles"),
        Map.entry("profil", "roles"), Map.entry("profile", "roles"));

    /** One data row; number is its position in the file (the header line is row 1). */
    record FileRow(int number, Map<String, String> values) {
    }

    record ParsedFile(List<FileRow> rows) {
    }

    private UserFileReader() {
    }

    static ParsedFile read(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException("The uploaded file is empty");
        }
        String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().toLowerCase(Locale.ROOT);
        List<List<String>> table;
        if (name.endsWith(".csv") || name.endsWith(".txt")) {
            table = readCsv(file);
        } else if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
            table = readExcel(file);
        } else {
            throw new BusinessException("Unsupported file type. Use .csv, .xlsx or .xls");
        }
        return toRows(table);
    }

    /** Lower case, no accents, every group of other characters becomes one underscore. */
    static String normalize(String text) {
        if (text == null) {
            return "";
        }
        String withoutAccents = Normalizer.normalize(text.trim(), Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return withoutAccents.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "_").replaceAll("^_+|_+$", "");
    }

    // ------------------------------------------------------------------ CSV

    private static List<List<String>> readCsv(MultipartFile file) {
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw new BusinessException("The file could not be read");
        }
        String text = decode(bytes);
        return CsvParser.parse(text, CsvParser.detectDelimiter(text));
    }

    /** UTF-8 (with or without BOM); when the bytes are not valid UTF-8, Windows-1252 (Excel "CSV" on Windows). */
    private static String decode(byte[] bytes) {
        int offset = 0;
        if (bytes.length >= 3 && (bytes[0] & 0xFF) == 0xEF && (bytes[1] & 0xFF) == 0xBB && (bytes[2] & 0xFF) == 0xBF) {
            offset = 3;
        }
        try {
            return StandardCharsets.UTF_8.newDecoder()
                .onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT)
                .decode(ByteBuffer.wrap(bytes, offset, bytes.length - offset))
                .toString();
        } catch (CharacterCodingException ex) {
            return new String(bytes, offset, bytes.length - offset, Charset.forName("windows-1252"));
        }
    }

    // ------------------------------------------------------------------ Excel

    private static List<List<String>> readExcel(MultipartFile file) {
        try (InputStream input = file.getInputStream(); Workbook workbook = WorkbookFactory.create(input)) {
            Sheet sheet = workbook.getSheetAt(0);
            DataFormatter formatter = new DataFormatter();
            FormulaEvaluator evaluator = workbook.getCreationHelper().createFormulaEvaluator();
            List<List<String>> table = new ArrayList<>();
            int lastRow = Math.min(sheet.getLastRowNum(), MAX_ROWS + 100);
            for (int r = 0; r <= lastRow; r++) {
                List<String> cells = new ArrayList<>();
                Row row = sheet.getRow(r);
                if (row != null) {
                    int lastCell = row.getLastCellNum();
                    for (int c = 0; c < lastCell; c++) {
                        Cell cell = row.getCell(c);
                        cells.add(cell == null ? "" : formatter.formatCellValue(cell, evaluator));
                    }
                }
                table.add(cells);
            }
            return table;
        } catch (IOException | RuntimeException ex) {
            throw new BusinessException("The Excel file could not be read (is it a valid, unprotected .xlsx or .xls?)");
        }
    }

    // ------------------------------------------------------------------ common

    private static ParsedFile toRows(List<List<String>> table) {
        int headerIndex = -1;
        for (int i = 0; i < table.size(); i++) {
            if (!isBlank(table.get(i))) {
                headerIndex = i;
                break;
            }
        }
        if (headerIndex < 0) {
            throw new BusinessException("The file contains no data");
        }

        Map<Integer, String> columns = new HashMap<>();
        List<String> header = table.get(headerIndex);
        for (int c = 0; c < header.size(); c++) {
            String canonical = ALIASES.get(normalize(header.get(c)));
            if (canonical != null && !columns.containsValue(canonical)) {
                columns.put(c, canonical);
            }
        }
        List<String> missing = REQUIRED_COLUMNS.stream().filter(col -> !columns.containsValue(col)).toList();
        List<String> missingColumns = new ArrayList<>(missing);
        // the e-mail is the sign-in identifier and receives the temporary password: the column is required
        if (!columns.containsValue("email")) {
            missingColumns.add("email");
        }
        if (!missingColumns.isEmpty()) {
            throw new BusinessException("Missing required column(s): " + String.join(", ", missingColumns)
                + ". Expected columns: nom, prenom, email, roles, ecoles "
                + "(the English headers 'Last name', 'First name', 'E-mail', 'Roles', 'Schools' are accepted too). "
                + "Passwords are never read from the file: each account receives a random temporary password by e-mail");
        }

        List<FileRow> rows = new ArrayList<>();
        for (int i = headerIndex + 1; i < table.size(); i++) {
            List<String> cells = table.get(i);
            if (isBlank(cells)) {
                continue;
            }
            Map<String, String> values = new HashMap<>();
            for (Map.Entry<Integer, String> column : columns.entrySet()) {
                String value = column.getKey() < cells.size() ? cells.get(column.getKey()).trim() : "";
                values.put(column.getValue(), value);
            }
            rows.add(new FileRow(i + 1, values));
        }
        if (rows.isEmpty()) {
            throw new BusinessException("The file contains no data rows");
        }
        if (rows.size() > MAX_ROWS) {
            throw new BusinessException("Too many rows (" + rows.size() + "): the limit is " + MAX_ROWS
                + " per file, split the file");
        }
        return new ParsedFile(rows);
    }

    private static boolean isBlank(List<String> cells) {
        return cells.stream().allMatch(cell -> cell == null || cell.isBlank());
    }
}
