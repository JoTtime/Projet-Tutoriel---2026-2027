package cm.saintjean.deliberation.audit.repository;

import cm.saintjean.deliberation.audit.entity.AuditLog;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {
}
