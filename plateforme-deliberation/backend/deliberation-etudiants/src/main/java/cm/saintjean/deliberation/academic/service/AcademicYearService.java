package cm.saintjean.deliberation.academic.service;

import cm.saintjean.deliberation.academic.dto.AcademicYearResponse;
import cm.saintjean.deliberation.academic.dto.ChangeYearStatusRequest;
import cm.saintjean.deliberation.academic.dto.CreateAcademicYearRequest;
import cm.saintjean.deliberation.academic.dto.SemesterRequest;
import cm.saintjean.deliberation.academic.dto.SemesterResponse;
import cm.saintjean.deliberation.academic.dto.UpdateAcademicYearRequest;
import cm.saintjean.deliberation.academic.dto.UpdateSemesterRequest;
import cm.saintjean.deliberation.academic.dto.YearContentResponse;
import cm.saintjean.deliberation.academic.entity.AnneeAcademique;
import cm.saintjean.deliberation.academic.entity.Semestre;
import cm.saintjean.deliberation.academic.entity.StatutAnnee;
import cm.saintjean.deliberation.academic.repository.AnneeAcademiqueRepository;
import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.exception.ConflictException;
import cm.saintjean.deliberation.exception.NotFoundException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Academic years and their two semesters (PB-10, F01, UC-04). Years are shared by SJI and SJM.
 * Every change is written to the audit log in the same transaction, with its reason when one is given.
 */
@Service
public class AcademicYearService {

    static final String ENTITY_YEAR = "AnneeAcademique";
    static final String ENTITY_SEMESTER = "Semestre";

    private static final Pattern LABEL = Pattern.compile("^(\\d{4})-(\\d{4})$");

    /** Earliest first year accepted (loading of earlier results). */
    static final int FIRST_YEAR_ALLOWED = 2000;
    /** A year can be planned this many calendar years ahead of today, no further. */
    static final int YEARS_AHEAD = 1;
    /** A year lasts between about 5 and 14 months. */
    static final int MIN_DAYS = 150;
    static final int MAX_DAYS = 430;
    /** A planned year can be opened this many days before its start (enrolments, set-up of the courses). */
    static final int OPEN_LEAD_DAYS = 30;

    private final AnneeAcademiqueRepository years;
    private final AuditService audit;
    private final List<OpenDeliberationsCheck> deliberationChecks;
    private final Clock clock;
    private final YearContentQuery content;

    public AcademicYearService(AnneeAcademiqueRepository years, AuditService audit,
                               List<OpenDeliberationsCheck> deliberationChecks, Clock clock,
                               YearContentQuery content) {
        this.years = years;
        this.audit = audit;
        this.deliberationChecks = deliberationChecks;
        this.clock = clock;
        this.content = content;
    }

    // ------------------------------------------------------------------ reading

    @Transactional(readOnly = true)
    public List<AcademicYearResponse> list() {
        return years.findAllByOrderByDateDebutDesc().stream().map(AcademicYearService::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public AcademicYearResponse get(Long id) {
        return toResponse(find(id));
    }

    /** The open year, shown in the header of every workspace; empty when no year is open. */
    @Transactional(readOnly = true)
    public Optional<AcademicYearResponse> current() {
        return years.findFirstByStatut(StatutAnnee.OUVERTE).map(AcademicYearService::toResponse);
    }

    // ------------------------------------------------------------------ creating and editing

    @Transactional
    public AcademicYearResponse create(CreateAcademicYearRequest request) {
        String libelle = request.libelle().trim();
        checkYear(libelle, request.dateDebut(), request.dateFin());
        checkPeriod(libelle, request.dateDebut(), request.dateFin(), LocalDate.now(clock));
        if (years.existsByLibelle(libelle)) {
            throw new ConflictException("The academic year " + libelle + " already exists");
        }
        years.findFirstByDateDebutLessThanEqualAndDateFinGreaterThanEqual(request.dateFin(), request.dateDebut())
            .ifPresent(other -> {
                throw overlap(other);
            });
        AnneeAcademique annee = years.save(AnneeAcademique.planifier(libelle, request.dateDebut(), request.dateFin()));
        Map<String, Object> after = snapshot(annee);
        after.put("semestres", annee.getSemestres().stream().map(AcademicYearService::snapshot).toList());
        audit.log(ENTITY_YEAR, annee.getId(), "CREATE", null, after, blankToNull(request.motif()));
        return toResponse(annee);
    }

    /** Label, dates and, in the same request, the semesters. Only a planned or open year; a reason if it is open. */
    @Transactional
    public AcademicYearResponse update(Long id, UpdateAcademicYearRequest request) {
        AnneeAcademique annee = find(id);
        annee.verifierModifiable();
        String motif = reasonFor(annee, request.motif());
        String libelle = request.libelle().trim();
        if (annee.getStatut() != StatutAnnee.PLANIFIEE && !libelle.equals(annee.getLibelle())) {
            throw new BusinessException("The label of " + annee.getLibelle() + " cannot change once the year is open: "
                + "deliberations may already refer to it");
        }
        checkYear(libelle, request.dateDebut(), request.dateFin());
        checkPeriod(libelle, request.dateDebut(), request.dateFin(), LocalDate.now(clock));
        if (years.existsByLibelleAndIdNot(libelle, id)) {
            throw new ConflictException("The academic year " + libelle + " already exists");
        }
        years.findFirstByDateDebutLessThanEqualAndDateFinGreaterThanEqualAndIdNot(
            request.dateFin(), request.dateDebut(), id).ifPresent(other -> {
                throw overlap(other);
            });

        Map<String, Object> yearBefore = snapshot(annee);
        Map<Integer, Map<String, Object>> semestersBefore = semesterSnapshots(annee);

        annee.modifier(libelle, request.dateDebut(), request.dateFin());
        List<SemesterRequest> semesters = request.semestres() == null ? List.of() : request.semestres();
        Set<Integer> ranks = new HashSet<>();
        for (SemesterRequest semester : semesters) {
            if (!ranks.add(semester.rang())) {
                throw new BusinessException("Semester " + semester.rang() + " is given twice");
            }
            semesterOf(annee, semester.rang()).update(semester.libelle().trim(), semester.dateDebut(), semester.dateFin());
        }
        checkSemesters(annee);
        years.save(annee);

        Map<String, Object> yearAfter = snapshot(annee);
        if (!yearAfter.equals(yearBefore)) {
            audit.log(ENTITY_YEAR, annee.getId(), "UPDATE", yearBefore, yearAfter, motif);
        }
        logChangedSemesters(annee, semestersBefore, motif);
        return toResponse(annee);
    }

    /** One semester: label and dates. Only in a planned or open year; a reason if the year is open. */
    @Transactional
    public AcademicYearResponse updateSemester(Long id, int rang, UpdateSemesterRequest request) {
        AnneeAcademique annee = find(id);
        annee.verifierModifiable();
        String motif = reasonFor(annee, request.motif());
        Map<Integer, Map<String, Object>> before = semesterSnapshots(annee);
        semesterOf(annee, rang).update(request.libelle().trim(), request.dateDebut(), request.dateFin());
        checkSemesters(annee);
        years.save(annee);
        logChangedSemesters(annee, before, motif);
        return toResponse(annee);
    }

    // ------------------------------------------------------------------ life cycle

    /** Open, close or archive. A reason is required to close or archive. A year never goes back. */
    @Transactional
    public AcademicYearResponse changeStatus(Long id, ChangeYearStatusRequest request) {
        AnneeAcademique annee = find(id);
        String motif = blankToNull(request.motif());
        Map<String, Object> before = snapshot(annee);
        String action = switch (request.statut()) {
            case OUVERTE -> {
                // a closed or archived year is refused by ouvrir() itself, before looking at the other years
                if (annee.getStatut() == StatutAnnee.PLANIFIEE) {
                    years.findFirstByStatut(StatutAnnee.OUVERTE)
                        .filter(open -> !open.getId().equals(annee.getId()))
                        .ifPresent(open -> {
                            throw new ConflictException(open.getLibelle()
                                + " is already open. Close it before opening another year");
                        });
                    checkCanOpen(annee, LocalDate.now(clock));
                }
                annee.ouvrir();
                yield "OPEN";
            }
            case CLOTUREE -> {
                requireReason(motif, "close");
                if (annee.getStatut() == StatutAnnee.OUVERTE && LocalDate.now(clock).isBefore(annee.getDateFin())) {
                    throw new BusinessException("The year " + annee.getLibelle() + " ends on " + annee.getDateFin()
                        + ": it can only be closed from that day. If the calendar changed, edit the end date first");
                }
                if (annee.getStatut() == StatutAnnee.OUVERTE || annee.getStatut() == StatutAnnee.PLANIFIEE) {
                    checkNoOpenDeliberation(annee);
                }
                annee.cloturer(LocalDate.now(clock));
                yield "CLOSE";
            }
            case ARCHIVEE -> {
                requireReason(motif, "archive");
                annee.archiver();
                yield "ARCHIVE";
            }
            case PLANIFIEE -> throw new BusinessException("A year cannot go back to PLANIFIEE");
        };
        years.save(annee);
        audit.log(ENTITY_YEAR, annee.getId(), action, before, snapshot(annee), motif);
        return toResponse(annee);
    }

    /** Deletes a planned year that holds nothing (created by mistake). Any other year is kept for the record. */
    @Transactional
    public void delete(Long id, String motif) {
        AnneeAcademique annee = find(id);
        if (annee.getStatut() != StatutAnnee.PLANIFIEE) {
            throw new BusinessException("Only a planned year can be deleted; " + annee.getLibelle() + " is "
                + annee.getStatut() + ". Close or archive it instead");
        }
        YearContentResponse held = content.contentOf(id);
        long deliberations = held.deliberations() == null ? 0
            : held.deliberations().values().stream().mapToLong(Long::longValue).sum();
        if (held.inscriptions() + held.classes() + held.enseignements() + held.notes() + deliberations > 0) {
            throw new ConflictException("The year " + annee.getLibelle() + " already holds data ("
                + held.inscriptions() + " enrolment(s), " + held.enseignements() + " course(s), "
                + deliberations + " deliberation(s)) and cannot be deleted");
        }
        Map<String, Object> before = snapshot(annee);
        before.put("semestres", annee.getSemestres().stream().map(AcademicYearService::snapshot).toList());
        years.delete(annee);
        audit.log(ENTITY_YEAR, id, "DELETE", before, null, blankToNull(motif));
    }

    private void checkNoOpenDeliberation(AnneeAcademique annee) {
        List<String> open = new ArrayList<>();
        for (OpenDeliberationsCheck check : deliberationChecks) {
            open.addAll(check.unclosedDeliberations(annee.getId()));
        }
        if (!open.isEmpty()) {
            throw new BusinessException(open.size() + " deliberation(s) of " + annee.getLibelle()
                + " are not closed yet: " + String.join("; ", open));
        }
        List<String> missing = new ArrayList<>();
        for (OpenDeliberationsCheck check : deliberationChecks) {
            missing.addAll(check.classesWithoutClosedDeliberation(annee.getId()));
        }
        if (!missing.isEmpty()) {
            throw new BusinessException("The year " + annee.getLibelle() + " cannot be closed: "
                + missing.size() + " class(es) have no closed deliberation yet: " + String.join("; ", missing));
        }
    }

    // ------------------------------------------------------------------ rules

    /** Label "2026-2027" (second year = first + 1), start in the first year, end in the second, after the start. */
    static void checkYear(String libelle, LocalDate debut, LocalDate fin) {
        Matcher m = LABEL.matcher(libelle);
        if (!m.matches()) {
            throw new BusinessException("The label must look like 2026-2027");
        }
        int first = Integer.parseInt(m.group(1));
        int second = Integer.parseInt(m.group(2));
        if (second != first + 1) {
            throw new BusinessException("The label " + libelle + " must cover two following years, such as "
                + first + "-" + (first + 1));
        }
        if (debut.getYear() != first) {
            throw new BusinessException("The start date must fall in " + first + ", the first year of the label");
        }
        if (fin.getYear() != second) {
            throw new BusinessException("The end date must fall in " + second + ", the second year of the label");
        }
        if (!fin.isAfter(debut)) {
            throw new BusinessException("The end date must come after the start date");
        }
    }

    /**
     * The year must be believable: not before 2000, not more than one year ahead of today, and between about 5 and
     * 14 months long (a typo such as 2080-2081 or 2026-01-01 to 2027-12-31 is refused).
     */
    static void checkPeriod(String libelle, LocalDate debut, LocalDate fin, LocalDate today) {
        int first = Integer.parseInt(libelle.substring(0, 4));
        int latest = today.getYear() + YEARS_AHEAD;
        if (first < FIRST_YEAR_ALLOWED) {
            throw new BusinessException("Academic years before " + FIRST_YEAR_ALLOWED + " are not accepted");
        }
        if (first > latest) {
            throw new BusinessException("A year can be planned one year ahead at most: the latest allowed today is "
                + latest + "-" + (latest + 1));
        }
        long days = ChronoUnit.DAYS.between(debut, fin);
        if (days < MIN_DAYS || days > MAX_DAYS) {
            throw new BusinessException("An academic year lasts between 5 and 14 months; " + libelle + " lasts "
                + days + " days (" + debut + " to " + fin + ")");
        }
    }

    /** A planned year opens from 30 days before its start until its end, with both semesters dated, in order. */
    private void checkCanOpen(AnneeAcademique annee, LocalDate today) {
        if (today.isAfter(annee.getDateFin())) {
            throw new BusinessException("The year " + annee.getLibelle() + " ended on " + annee.getDateFin()
                + ": it cannot be opened any more. Close it directly to load its results");
        }
        LocalDate earliest = annee.getDateDebut().minusDays(OPEN_LEAD_DAYS);
        if (today.isBefore(earliest)) {
            throw new BusinessException("The year " + annee.getLibelle() + " starts on " + annee.getDateDebut()
                + ": it can be opened from " + earliest);
        }
        if (annee.getSemestres().stream().anyMatch(s -> s.getDateDebut() == null || s.getDateFin() == null)) {
            throw new BusinessException("Give the dates of both semesters of " + annee.getLibelle()
                + " before opening it");
        }
        years.findFirstByStatutInAndDateDebutAfterOrderByDateDebutDesc(
            List.of(StatutAnnee.OUVERTE, StatutAnnee.CLOTUREE, StatutAnnee.ARCHIVEE), annee.getDateDebut())
            .ifPresent(later -> {
                throw new BusinessException("The year " + later.getLibelle() + ", which comes after "
                    + annee.getLibelle() + ", was already opened: years are opened in chronological order");
            });
    }

    private static ConflictException overlap(AnneeAcademique other) {
        return new ConflictException("The dates overlap the year " + other.getLibelle() + " ("
            + other.getDateDebut() + " to " + other.getDateFin() + ")");
    }

    /** Both dates or none; inside the year; semester 1 ends before semester 2 starts; distinct labels. */
    static void checkSemesters(AnneeAcademique annee) {
        for (Semestre s : annee.getSemestres()) {
            if ((s.getDateDebut() == null) != (s.getDateFin() == null)) {
                throw new BusinessException("Semester " + s.getRang() + ": give both dates, or none");
            }
            if (s.getDateDebut() == null) {
                continue;
            }
            if (!s.getDateFin().isAfter(s.getDateDebut())) {
                throw new BusinessException("Semester " + s.getRang() + ": the end date must come after the start date");
            }
            if (s.getDateDebut().isBefore(annee.getDateDebut()) || s.getDateFin().isAfter(annee.getDateFin())) {
                throw new BusinessException("Semester " + s.getRang() + " must fall inside the year ("
                    + annee.getDateDebut() + " to " + annee.getDateFin() + ")");
            }
        }
        Optional<Semestre> first = annee.semestre(1);
        Optional<Semestre> second = annee.semestre(2);
        if (first.isPresent() && second.isPresent()) {
            Semestre s1 = first.get();
            Semestre s2 = second.get();
            if (s1.getDateFin() != null && s2.getDateDebut() != null && !s2.getDateDebut().isAfter(s1.getDateFin())) {
                throw new BusinessException("Semester 2 must start after semester 1 ends (" + s1.getDateFin() + ")");
            }
            if (s1.getLibelle().equalsIgnoreCase(s2.getLibelle())) {
                throw new BusinessException("The two semesters need different labels");
            }
        }
    }

    /** The reason is required to change an open year: marks may already depend on it. */
    private static String reasonFor(AnneeAcademique annee, String motif) {
        String reason = blankToNull(motif);
        if (annee.getStatut() == StatutAnnee.OUVERTE && reason == null) {
            throw new BusinessException("The year " + annee.getLibelle() + " is open: give a reason for the change");
        }
        return reason;
    }

    private static void requireReason(String motif, String verb) {
        if (motif == null) {
            throw new BusinessException("Give a reason to " + verb + " a year");
        }
    }

    // ------------------------------------------------------------------ helpers

    private AnneeAcademique find(Long id) {
        return years.findById(id).orElseThrow(() -> new NotFoundException("Academic year " + id + " not found"));
    }

    private static Semestre semesterOf(AnneeAcademique annee, int rang) {
        return annee.semestre(rang).orElseThrow(() ->
            new NotFoundException("Semester " + rang + " of " + annee.getLibelle() + " not found"));
    }

    private void logChangedSemesters(AnneeAcademique annee, Map<Integer, Map<String, Object>> before, String motif) {
        for (Semestre s : annee.getSemestres()) {
            Map<String, Object> after = snapshot(s);
            Map<String, Object> old = before.get(s.getRang());
            if (!Objects.equals(old, after)) {
                audit.log(ENTITY_SEMESTER, s.getId(), "UPDATE", old, after, motif);
            }
        }
    }

    private static Map<Integer, Map<String, Object>> semesterSnapshots(AnneeAcademique annee) {
        Map<Integer, Map<String, Object>> snapshots = new LinkedHashMap<>();
        annee.getSemestres().forEach(s -> snapshots.put(s.getRang(), snapshot(s)));
        return snapshots;
    }

    static Map<String, Object> snapshot(AnneeAcademique annee) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("libelle", annee.getLibelle());
        values.put("dateDebut", Objects.toString(annee.getDateDebut(), null));
        values.put("dateFin", Objects.toString(annee.getDateFin(), null));
        values.put("statut", annee.getStatut().name());
        return values;
    }

    static Map<String, Object> snapshot(Semestre semestre) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("annee", semestre.getAnneeAcademique().getLibelle());
        values.put("rang", semestre.getRang());
        values.put("libelle", semestre.getLibelle());
        values.put("dateDebut", Objects.toString(semestre.getDateDebut(), null));
        values.put("dateFin", Objects.toString(semestre.getDateFin(), null));
        return values;
    }

    static AcademicYearResponse toResponse(AnneeAcademique annee) {
        List<SemesterResponse> semesters = annee.getSemestres().stream()
            .map(s -> new SemesterResponse(s.getId(), s.getRang(), s.getLibelle(), s.getDateDebut(), s.getDateFin()))
            .toList();
        return new AcademicYearResponse(annee.getId(), annee.getLibelle(), annee.getDateDebut(), annee.getDateFin(),
            annee.getStatut(), semesters);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
