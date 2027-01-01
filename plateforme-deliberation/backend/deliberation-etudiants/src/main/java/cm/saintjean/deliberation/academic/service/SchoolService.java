package cm.saintjean.deliberation.academic.service;

import cm.saintjean.deliberation.academic.dto.CreateSchoolRequest;
import cm.saintjean.deliberation.academic.dto.MySchoolsResponse;
import cm.saintjean.deliberation.academic.dto.MySchoolsResponse.MySchoolItem;
import cm.saintjean.deliberation.academic.dto.SchoolCopySummary;
import cm.saintjean.deliberation.academic.dto.SchoolResponse;
import cm.saintjean.deliberation.academic.dto.UpdateSchoolLogoRequest;
import cm.saintjean.deliberation.academic.dto.UpdateSchoolRequest;
import cm.saintjean.deliberation.academic.entity.Ecole;
import cm.saintjean.deliberation.academic.entity.EcoleLogo;
import cm.saintjean.deliberation.academic.entity.SchoolColor;
import cm.saintjean.deliberation.academic.repository.EcoleLogoRepository;
import cm.saintjean.deliberation.academic.repository.EcoleRepository;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.exception.ConflictException;
import cm.saintjean.deliberation.exception.NotFoundException;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.identity.service.AdminScope;
import cm.saintjean.deliberation.identity.service.SchoolEmailDomain;
import cm.saintjean.deliberation.security.Permission;
import java.text.Normalizer;
import java.util.Base64;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * School configuration (PB-64): create, edit and deactivate schools without deleting their data.
 * Only someone who manages every school may change school settings; creating a school keeps those
 * accounts attached to every school.
 */
@Service
public class SchoolService {

    static final String ENTITY = "Ecole";
    private static final String SETTINGS = "The settings of a school";

    private static final Pattern CODE_PATTERN = Pattern.compile("^[A-Z0-9-]{2,10}$");
    private static final Pattern DOMAIN_PATTERN =
        Pattern.compile("^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final Pattern PHONE_PATTERN = Pattern.compile("^[0-9 +().-]+$");
    private static final Set<String> PUBLIC_MAIL_PROVIDERS =
        Set.of("gmail", "yahoo", "outlook", "hotmail", "icloud");
    static final int MAX_LOGO_BYTES = 200 * 1024;
    private static final int MAX_LOGO_DATA_URL_LENGTH = 320 * 1024;

    private final EcoleRepository schools;
    private final EcoleLogoRepository logos;
    private final UtilisateurRepository users;
    private final AdminScope scope;
    private final AuditService audit;
    private final JdbcTemplate jdbc;
    private final SchoolConfigurationCopy configurationCopy;

    public SchoolService(EcoleRepository schools, EcoleLogoRepository logos, UtilisateurRepository users,
                         AdminScope scope, AuditService audit, JdbcTemplate jdbc,
                         SchoolConfigurationCopy configurationCopy) {
        this.schools = schools;
        this.logos = logos;
        this.users = users;
        this.scope = scope;
        this.audit = audit;
        this.jdbc = jdbc;
        this.configurationCopy = configurationCopy;
    }

    /** Schools of the signed-in account, sorted by code, with settings, logo and counts. */
    @Transactional(readOnly = true)
    public List<SchoolResponse> list() {
        List<Ecole> own = scope.schools().stream()
            .sorted(Comparator.comparing(Ecole::getCode, String.CASE_INSENSITIVE_ORDER))
            .toList();
        if (own.isEmpty()) {
            return List.of();
        }
        boolean everySchool = scope.managesEverySchool();
        List<Long> ids = own.stream().map(Ecole::getId).toList();
        Map<Long, String> logoMap = loadLogos(ids);
        Map<Long, SchoolCounts> countsMap = loadCounts(ids);
        return own.stream()
            .map(school -> toResponse(school, logoMap.get(school.getId()),
                countsMap.getOrDefault(school.getId(), SchoolCounts.ZERO), everySchool))
            .toList();
    }

    /** Schools of any signed-in user, for the top bar, theme colour and logo. */
    @Transactional(readOnly = true)
    public MySchoolsResponse mySchools() {
        List<Ecole> own = scope.schools().stream()
            .sorted(Comparator.comparing(Ecole::getCode, String.CASE_INSENSITIVE_ORDER))
            .toList();
        Map<Long, String> logoMap = own.isEmpty()
            ? Map.of()
            : loadLogos(own.stream().map(Ecole::getId).toList());
        List<MySchoolItem> items = own.stream()
            .map(school -> new MySchoolItem(school.getId(), school.getCode(), school.getLibelle(),
                school.isActif(), school.getCouleur(), logoMap.get(school.getId())))
            .toList();
        return new MySchoolsResponse(scope.managesEverySchool(), items);
    }

    @Transactional
    public SchoolResponse create(CreateSchoolRequest request) {
        scope.assertManagesEverySchool(SETTINGS);

        String code = validateCode(request.code());
        String libelle = validateLibelle(request.libelle());
        SchoolColor couleur = request.couleur() != null ? request.couleur() : SchoolColor.BLUE;
        String domaineEmail = validateDomain(request.domaineEmail());
        String email = validateContactEmail(request.email());
        String telephone = validateTelephone(request.telephone());
        String adresse = validateAdresse(request.adresse());

        List<Ecole> all = schools.findAll();
        assertCodeAndNameFree(code, libelle, all, null);
        assertDomainFree(domaineEmail, all, null);

        Ecole source = request.copieDe() == null ? null : findAccessible(request.copieDe());

        // Find accounts that manage every school BEFORE saving, otherwise the new school would break their count.
        List<Utilisateur> everySchoolManagers = users.findOfEverySchoolWith(Permission.MANAGE_SCHOOLS.name());

        Ecole school = new Ecole(code, libelle);
        school.setCouleur(couleur);
        school.setDomaineEmail(domaineEmail);
        school.setContacts(email, telephone, adresse);
        Ecole saved = schools.saveAndFlush(school);

        for (Utilisateur manager : everySchoolManagers) {
            manager.getEcoles().add(saved);
            users.save(manager);
        }
        if (!everySchoolManagers.isEmpty()) {
            users.flush();
        }

        SchoolCopySummary copied = null;
        Map<String, Object> after = snapshot(saved);
        if (source != null) {
            copied = configurationCopy.copy(source, saved);
            after.put("copieDe", source.getCode());
            after.put("copie", copied.toMap());
        }

        audit.logInSchool(saved.getId(), ENTITY, saved.getId(), "CREATE", null, after, null);
        SchoolCounts counts = copied == null ? SchoolCounts.ZERO : new SchoolCounts(copied.filieres(), 0, 0);
        return toResponse(saved, null, counts, true, copied);
    }

    @Transactional
    public SchoolResponse update(Long id, UpdateSchoolRequest request) {
        scope.assertManagesEverySchool(SETTINGS);
        Ecole school = findAccessible(id);

        String code = validateCode(request.code());
        String libelle = validateLibelle(request.libelle());
        SchoolColor couleur = request.couleur() != null ? request.couleur() : school.getCouleur();
        String domaineEmail = validateDomain(request.domaineEmail());
        String email = validateContactEmail(request.email());
        String telephone = validateTelephone(request.telephone());
        String adresse = validateAdresse(request.adresse());

        List<Ecole> all = schools.findAll();
        assertCodeAndNameFree(code, libelle, all, school);
        assertDomainFree(domaineEmail, all, school);

        Map<String, Object> before = snapshot(school);
        school.rename(code, libelle);
        school.setCouleur(couleur);
        school.setDomaineEmail(domaineEmail);
        school.setContacts(email, telephone, adresse);
        Ecole saved = schools.saveAndFlush(school);

        Map<String, Object> after = snapshot(saved);
        if (!after.equals(before)) {
            audit.logInSchool(saved.getId(), ENTITY, saved.getId(), "UPDATE", before, after, null);
        }
        return toResponse(saved, loadLogo(saved.getId()), loadCounts(List.of(saved.getId()))
            .getOrDefault(saved.getId(), SchoolCounts.ZERO), true);
    }

    @Transactional
    public SchoolResponse setActive(Long id, boolean actif) {
        scope.assertManagesEverySchool(SETTINGS);
        Ecole school = findAccessible(id);

        if (school.isActif() != actif) {
            if (!actif && schools.countByActifTrue() <= 1) {
                throw new BusinessException("The last active school cannot be deactivated");
            }
            Map<String, Object> before = snapshot(school);
            school.setActif(actif);
            school = schools.saveAndFlush(school);
            audit.logInSchool(school.getId(), ENTITY, school.getId(),
                actif ? "ACTIVATE" : "DEACTIVATE", before, snapshot(school), null);
        }
        return toResponse(school, loadLogo(school.getId()), loadCounts(List.of(school.getId()))
            .getOrDefault(school.getId(), SchoolCounts.ZERO), true);
    }

    @Transactional
    public SchoolResponse updateLogo(Long id, UpdateSchoolLogoRequest request) {
        scope.assertManagesEverySchool(SETTINGS);
        Ecole school = findAccessible(id);

        DecodedLogo decoded = decodeAndVerifyLogo(request.logo());
        EcoleLogo existing = logos.findById(school.getId()).orElse(null);
        Map<String, Object> before = existing == null ? null : logoSnapshot(existing);

        EcoleLogo saved = logos.saveAndFlush(new EcoleLogo(school.getId(), decoded.mimeType(), decoded.bytes()));
        audit.logInSchool(school.getId(), ENTITY, school.getId(), "UPDATE_LOGO", before, logoSnapshot(saved), null);

        return toResponse(school, saved.toDataUrl(), loadCounts(List.of(school.getId()))
            .getOrDefault(school.getId(), SchoolCounts.ZERO), true);
    }

    @Transactional
    public void deleteLogo(Long id) {
        scope.assertManagesEverySchool(SETTINGS);
        Ecole school = findAccessible(id);

        EcoleLogo existing = logos.findById(school.getId()).orElse(null);
        if (existing != null) {
            Map<String, Object> before = logoSnapshot(existing);
            logos.delete(existing);
            logos.flush();
            audit.logInSchool(school.getId(), ENTITY, school.getId(), "DELETE_LOGO", before, null, null);
        }
    }

    // ------------------------------------------------------------------ validation helpers

    private Ecole findAccessible(Long id) {
        Ecole school = schools.findById(id)
            .orElseThrow(() -> new NotFoundException("School " + id + " not found"));
        if (!scope.contains(school)) {
            throw new NotFoundException("School " + id + " not found");
        }
        return school;
    }

    private static String validateCode(String raw) {
        String code = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
        if (!CODE_PATTERN.matcher(code).matches()) {
            throw new BusinessException(
                "The school code must contain 2 to 10 letters, digits or hyphens");
        }
        return code;
    }

    private static String validateLibelle(String raw) {
        String libelle = raw == null ? "" : raw.trim();
        if (libelle.isEmpty()) {
            throw new BusinessException("The name of the school is required");
        }
        if (libelle.length() > 150) {
            throw new BusinessException("The name of the school has 150 characters at most");
        }
        return libelle;
    }

    static String validateDomain(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String domain = raw.trim();
        if (domain.startsWith("@")) {
            domain = domain.substring(1).trim();
        }
        domain = domain.toLowerCase(Locale.ROOT);
        if (domain.length() < 2 || domain.length() > 100 || !DOMAIN_PATTERN.matcher(domain).matches()) {
            throw new BusinessException(
                "The e-mail domain '" + raw.trim() + "' is not valid (use host characters only, e.g. myuniversity.edu)");
        }
        for (String provider : PUBLIC_MAIL_PROVIDERS) {
            if (SchoolEmailDomain.overlap(domain, provider)) {
                throw new BusinessException(
                    "Public mail providers (" + provider + ") cannot be used as a school e-mail domain");
            }
        }
        return domain;
    }

    private static String validateContactEmail(String raw) {
        String email = blankToNull(raw);
        if (email == null) {
            return null;
        }
        email = email.toLowerCase(Locale.ROOT);
        if (email.length() > 150 || !EMAIL_PATTERN.matcher(email).matches()) {
            throw new BusinessException("The contact e-mail '" + email + "' is not valid");
        }
        return email;
    }

    private static String validateTelephone(String raw) {
        String phone = blankToNull(raw);
        if (phone == null) {
            return null;
        }
        if (phone.length() > 30 || !PHONE_PATTERN.matcher(phone).matches()
            || !phone.chars().anyMatch(Character::isDigit)) {
            throw new BusinessException(
                "The telephone number may only contain digits, spaces and + ( ) . - (30 characters at most)");
        }
        return phone;
    }

    private static String validateAdresse(String raw) {
        String address = blankToNull(raw);
        if (address != null && address.length() > 200) {
            throw new BusinessException("The address has 200 characters at most");
        }
        return address;
    }

    private static void assertCodeAndNameFree(String code, String libelle, Collection<Ecole> all, Ecole self) {
        String normalizedName = normalizeName(libelle);
        for (Ecole other : all) {
            if (self != null && other.getId() != null && other.getId().equals(self.getId())) {
                continue;
            }
            if (other.getCode().equalsIgnoreCase(code)) {
                throw new ConflictException("A school with code '" + code + "' already exists");
            }
            if (normalizeName(other.getLibelle()).equals(normalizedName)) {
                throw new ConflictException("A school named '" + libelle + "' already exists");
            }
        }
    }

    private void assertDomainFree(String domain, Collection<Ecole> all, Ecole self) {
        if (domain == null) {
            return;
        }
        Long selfId = self == null ? null : self.getId();
        for (Ecole other : all) {
            if (selfId != null && other.getId() != null && other.getId().equals(selfId)) {
                continue;
            }
            if (other.getDomaineEmail() != null && SchoolEmailDomain.overlap(domain, other.getDomaineEmail())) {
                throw new ConflictException("The e-mail domain '" + domain + "' overlaps with school "
                    + other.getCode() + " (@" + other.getDomaineEmail() + ")");
            }
        }
        for (Object[] row : users.findSingleSchoolEmailsOutside(selfId)) {
            String accountEmail = (String) row[0];
            String otherSchoolCode = (String) row[1];
            int at = accountEmail == null ? -1 : accountEmail.lastIndexOf('@');
            if (at >= 0) {
                String host = accountEmail.substring(at + 1).trim().toLowerCase(Locale.ROOT);
                if (!host.isEmpty() && SchoolEmailDomain.overlap(host, domain)) {
                    throw new ConflictException("The e-mail domain '" + domain
                        + "' is already used by an account of school " + otherSchoolCode);
                }
            }
        }
    }

    private static String normalizeName(String text) {
        String withoutAccents = Normalizer.normalize(text.trim(), Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return withoutAccents.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "_").replaceAll("^_+|_+$", "");
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    // ------------------------------------------------------------------ logo decoding & magic bytes

    private record DecodedLogo(String mimeType, byte[] bytes) {
    }

    /**
     * Decodes a base64 data URL and detects the real image format from its first bytes (magic numbers),
     * never trusting the announced MIME type. Accepts PNG, JPEG and WebP up to 200 KB; refuses SVG and fakes.
     */
    static DecodedLogo decodeAndVerifyLogo(String dataUrl) {
        if (dataUrl == null || dataUrl.isBlank()) {
            throw new BusinessException("The logo is required");
        }
        String trimmed = dataUrl.trim();
        if (trimmed.length() > MAX_LOGO_DATA_URL_LENGTH) {
            throw new BusinessException("The logo is too large (200 KB maximum)");
        }
        int comma = trimmed.indexOf(',');
        if (!trimmed.startsWith("data:") || comma < 0 || !trimmed.substring(0, comma).endsWith(";base64")) {
            throw new BusinessException("The logo must be sent as a base64 data URL (PNG, JPEG or WebP)");
        }
        String base64 = trimmed.substring(comma + 1).replaceAll("\\s+", "");
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(base64);
        } catch (IllegalArgumentException ex) {
            throw new BusinessException("The logo is not valid base64 data");
        }
        if (bytes.length == 0) {
            throw new BusinessException("The logo is empty");
        }
        if (bytes.length > MAX_LOGO_BYTES) {
            throw new BusinessException("The logo is too large (200 KB maximum)");
        }
        String detected = detectImageType(bytes);
        if (detected == null) {
            throw new BusinessException("Unsupported logo format: only PNG, JPEG and WebP images are accepted (no SVG)");
        }
        return new DecodedLogo(detected, bytes);
    }

    private static String detectImageType(byte[] b) {
        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if (b.length >= 8
            && (b[0] & 0xFF) == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47
            && b[4] == 0x0D && b[5] == 0x0A && b[6] == 0x1A && b[7] == 0x0A) {
            return "image/png";
        }
        // JPEG: FF D8 FF
        if (b.length >= 3
            && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        // WebP: RIFF....WEBP
        if (b.length >= 12
            && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
            && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            return "image/webp";
        }
        return null;
    }

    private static Map<String, Object> logoSnapshot(EcoleLogo logo) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("type", logo.getType());
        values.put("size", logo.getSize());
        return values;
    }

    // ------------------------------------------------------------------ logos, counts & audit

    private String loadLogo(Long schoolId) {
        return logos.findById(schoolId).map(EcoleLogo::toDataUrl).orElse(null);
    }

    private Map<Long, String> loadLogos(Collection<Long> schoolIds) {
        Map<Long, String> map = new HashMap<>();
        for (EcoleLogo logo : logos.findAllById(schoolIds)) {
            map.put(logo.getEcoleId(), logo.toDataUrl());
        }
        return map;
    }

    private record SchoolCounts(long filieres, long classes, long utilisateursExclusifs) {
        static final SchoolCounts ZERO = new SchoolCounts(0, 0, 0);
    }

    private Map<Long, SchoolCounts> loadCounts(List<Long> schoolIds) {
        if (schoolIds.isEmpty()) {
            return Map.of();
        }
        String placeholders = String.join(",", Collections.nCopies(schoolIds.size(), "?"));
        String sql = "SELECT e.id, "
            + "(SELECT count(*) FROM filiere f WHERE f.ecole_id = e.id) AS filieres, "
            + "(SELECT count(*) FROM classe c JOIN cycle cy ON cy.id = c.cycle_id WHERE cy.ecole_id = e.id) AS classes, "
            + "(SELECT count(*) FROM utilisateur_ecole ue "
            + "   JOIN utilisateur u ON u.id = ue.utilisateur_id "
            + "  WHERE ue.ecole_id = e.id AND u.actif = true "
            + "    AND (SELECT count(*) FROM utilisateur_ecole ue2 WHERE ue2.utilisateur_id = ue.utilisateur_id) = 1) AS seuls "
            + "FROM ecole e WHERE e.id IN (" + placeholders + ")";
        Map<Long, SchoolCounts> result = new HashMap<>();
        jdbc.query(sql, rs -> {
            result.put(rs.getLong("id"),
                new SchoolCounts(rs.getLong("filieres"), rs.getLong("classes"), rs.getLong("seuls")));
        }, schoolIds.toArray());
        return result;
    }

    private static Map<String, Object> snapshot(Ecole school) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("code", school.getCode());
        values.put("libelle", school.getLibelle());
        values.put("actif", school.isActif());
        values.put("couleur", school.getCouleur().name());
        values.put("domaineEmail", school.getDomaineEmail());
        values.put("email", school.getEmail());
        values.put("telephone", school.getTelephone());
        values.put("adresse", school.getAdresse());
        return values;
    }

    private static SchoolResponse toResponse(Ecole school, String logo, SchoolCounts counts, boolean modifiable) {
        return toResponse(school, logo, counts, modifiable, null);
    }

    private static SchoolResponse toResponse(Ecole school, String logo, SchoolCounts counts, boolean modifiable,
                                             SchoolCopySummary copie) {
        return new SchoolResponse(
            school.getId(),
            school.getCode(),
            school.getLibelle(),
            school.isActif(),
            school.getCouleur(),
            school.getDomaineEmail(),
            school.getEmail(),
            school.getTelephone(),
            school.getAdresse(),
            logo,
            counts.filieres(),
            counts.classes(),
            counts.utilisateursExclusifs(),
            modifiable,
            copie);
    }
}
