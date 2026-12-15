package cm.saintjean.deliberation.academic.service;

import cm.saintjean.deliberation.academic.dto.YearContentResponse;
import cm.saintjean.deliberation.academic.entity.AnneeAcademique;
import cm.saintjean.deliberation.academic.entity.Semestre;
import cm.saintjean.deliberation.academic.repository.AnneeAcademiqueRepository;
import cm.saintjean.deliberation.audit.dto.AuditEntryResponse;
import cm.saintjean.deliberation.audit.service.AuditQueryService;
import cm.saintjean.deliberation.exception.NotFoundException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The page of one academic year (UC-04): what it holds and its history. Both are read only.
 */
@Service
public class AcademicYearDetailService {

    private final AnneeAcademiqueRepository years;
    private final YearContentQuery content;
    private final AuditQueryService auditLog;

    public AcademicYearDetailService(AnneeAcademiqueRepository years, YearContentQuery content, AuditQueryService auditLog) {
        this.years = years;
        this.content = content;
        this.auditLog = auditLog;
    }

    @Transactional(readOnly = true)
    public YearContentResponse content(Long id) {
        return content.contentOf(find(id).getId());
    }

    /** Every change of the year and of its two semesters, with its author and reason, the newest first. */
    @Transactional(readOnly = true)
    public List<AuditEntryResponse> history(Long id) {
        AnneeAcademique annee = find(id);
        Map<String, List<Long>> objects = new LinkedHashMap<>();
        objects.put(AcademicYearService.ENTITY_YEAR, List.of(annee.getId()));
        objects.put(AcademicYearService.ENTITY_SEMESTER, annee.getSemestres().stream().map(Semestre::getId).toList());
        return auditLog.history(objects);
    }

    private AnneeAcademique find(Long id) {
        return years.findById(id).orElseThrow(() -> new NotFoundException("Academic year " + id + " not found"));
    }
}
