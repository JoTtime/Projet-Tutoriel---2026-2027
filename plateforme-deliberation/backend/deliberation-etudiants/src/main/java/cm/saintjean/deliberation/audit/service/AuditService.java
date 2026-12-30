package cm.saintjean.deliberation.audit.service;

import cm.saintjean.deliberation.audit.entity.AuditLog;
import cm.saintjean.deliberation.audit.repository.AuditLogRepository;
import cm.saintjean.deliberation.security.CurrentUser;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * Writes the audit journal. Called inside the business transaction, so an action and its
 * audit line are saved together or rolled back together.
 */
@Service
public class AuditService {

    private final AuditLogRepository repository;

    public AuditService(AuditLogRepository repository) {
        this.repository = repository;
    }

    /** Logs an action done by the currently authenticated user. */
    @Transactional
    public void log(String entite, Long entiteId, String action,
                    Map<String, Object> avant, Map<String, Object> apres, String motif) {
        logInSchool(null, entite, entiteId, action, avant, apres, motif);
    }

    /** Logs a school-scoped action done by the currently authenticated user (strict multi-tenant audit). */
    @Transactional
    public void logInSchool(Long ecoleId, String entite, Long entiteId, String action,
                            Map<String, Object> avant, Map<String, Object> apres, String motif) {
        String motifCourt = motif != null && motif.length() > 1000 ? motif.substring(0, 1000) : motif;
        repository.save(new AuditLog(entite, entiteId, action, avant, apres, motifCourt,
            CurrentUser.idOrNull(), clientIp(), ecoleId));
    }

    /** Logs an action done by a given user (used at login, when nobody is authenticated yet). */
    @Transactional
    public void logAs(Long utilisateurId, String entite, Long entiteId, String action,
                      Map<String, Object> avant, Map<String, Object> apres, String motif) {
        String motifCourt = motif != null && motif.length() > 1000 ? motif.substring(0, 1000) : motif;
        repository.save(new AuditLog(entite, entiteId, action, avant, apres, motifCourt, utilisateurId, clientIp()));
    }

    private static String clientIp() {
        RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
        if (attributes instanceof ServletRequestAttributes servletAttributes) {
            String ip = servletAttributes.getRequest().getRemoteAddr();
            return ip != null && ip.length() > 45 ? ip.substring(0, 45) : ip;
        }
        return null;
    }
}
