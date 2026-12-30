package cm.saintjean.deliberation.security;

import cm.saintjean.deliberation.audit.service.AuditService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authorization.AuthorizationDeniedException;
import org.springframework.security.authorization.ExpressionAuthorizationDecision;
import org.springframework.stereotype.Component;

/** Writes every refused action (403) to the audit log: who asked, for which operation, and the rule that refused it. */
@Component
public class AccessDenialAudit {
    static final String ENTITY = "Utilisateur";
    static final String ACTION = "SECURITY_VIOLATION";

    private static final Logger logger = LoggerFactory.getLogger(AccessDenialAudit.class);
    private final AuditService audit;

    public AccessDenialAudit(final AuditService audit) {
        this.audit = audit;
    }

    public void record(HttpServletRequest request, AccessDeniedException denied){
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("operation", request.getMethod() + " " + request.getRequestURI());
        if (denied instanceof AuthorizationDeniedException refused && refused.getAuthorizationResult() instanceof ExpressionAuthorizationDecision decision){
            details.put("rule", decision.getExpression().getExpressionString());
        }
        try{
            audit.log(ENTITY, CurrentUser.idOrNull(), ACTION, null, details, "Access denied: missing permission");
        } catch (RuntimeException ex){
            // the person must get the 403 even when the audit log cannot be written
            logger.error("Refused action not written to audit log: {}", details, ex);
        }

    }

}
