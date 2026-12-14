package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.audit.service.AuditService;
import cm.saintjean.deliberation.exception.BusinessException;
import cm.saintjean.deliberation.exception.NotFoundException;
import cm.saintjean.deliberation.identity.dto.ChangePasswordRequest;
import cm.saintjean.deliberation.identity.dto.PasswordChangedResponse;
import cm.saintjean.deliberation.identity.dto.UpdateProfileRequest;
import cm.saintjean.deliberation.identity.dto.UserResponse;
import cm.saintjean.deliberation.identity.entity.ClientType;
import cm.saintjean.deliberation.identity.entity.RoleCode;
import cm.saintjean.deliberation.identity.entity.SessionUtilisateur;
import cm.saintjean.deliberation.identity.entity.SessionUtilisateur.MotifFin;
import cm.saintjean.deliberation.identity.entity.Utilisateur;
import cm.saintjean.deliberation.identity.repository.UtilisateurRepository;
import cm.saintjean.deliberation.security.CurrentUser;
import cm.saintjean.deliberation.security.JwtService;
import cm.saintjean.deliberation.security.UserPrincipal;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** A user viewing and updating their own profile and password. */
@Service
public class ProfileService {

    private static final String ENTITY = "Utilisateur";

    private final UtilisateurRepository users;
    private final PasswordEncoder passwordEncoder;
    private final AuditService audit;
    private final UserMapper mapper;
    private final JwtService jwtService;
    private final SessionService sessions;

    public ProfileService(UtilisateurRepository users, PasswordEncoder passwordEncoder,
                          AuditService audit, UserMapper mapper, JwtService jwtService, SessionService sessions) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.audit = audit;
        this.mapper = mapper;
        this.jwtService = jwtService;
        this.sessions = sessions;
    }

    @Transactional(readOnly = true)
    public UserResponse me() {
        return mapper.toResponse(current());
    }

    @Transactional
    public UserResponse updateMe(UpdateProfileRequest request) {
        Utilisateur user = current();
        Map<String, Object> before = mapper.snapshot(user);

        // Only the names: the e-mail (sign-in identifier) is managed by the administrator.
        user.setNom(request.nom().trim());
        user.setPrenom(request.prenom().trim());
        user = users.save(user);

        audit.log(ENTITY, user.getId(), "PROFILE_UPDATE", before, mapper.snapshot(user), null);
        return mapper.toResponse(user);
    }

    /**
     * Changes my password. Every token issued before is revoked (the token version of the account is
     * raised, its sessions end) and a new session and token for the same client are returned, so the
     * person stays signed in here and nowhere else. This is also the only action a user on a temporary password may perform.
     *
     * @param client the client of the current token; when unknown, the first client the roles allow
     * @param sessionId the session of the current token: the new session keeps its device
     */
    @Transactional
    public PasswordChangedResponse changePassword(ChangePasswordRequest request, ClientType client, UUID sessionId) {
        Utilisateur user = current();
        if (!passwordEncoder.matches(request.currentPassword(), user.getMotDePasse())) {
            throw new BusinessException("The current password is incorrect");
        }
        if (request.currentPassword().equals(request.newPassword())) {
            throw new BusinessException("The new password must be different from the current one");
        }
        PasswordPolicy.check(request.newPassword());

        user.setMotDePasse(passwordEncoder.encode(request.newPassword()));
        user.setDoitChangerMdp(false);
        user.invalidateTokens();
        users.save(user);

        audit.log(ENTITY, user.getId(), "PASSWORD_CHANGE", null, null, null);

        ClientType target = client != null ? client : defaultClient(user);
        SessionUtilisateur current = sessions.get(sessionId);
        String device = current != null && current.getUtilisateurId().equals(user.getId()) ? current.getAppareil() : null;
        sessions.endAllOf(user.getId(), MotifFin.MOT_DE_PASSE);
        SessionUtilisateur session = sessions.open(user.getId(), target, device);
        return new PasswordChangedResponse(jwtService.generate(UserPrincipal.from(user), target, session.getId()), "Bearer",
            jwtService.getExpiresInSeconds(target), sessions.getIdleTimeoutSeconds(target));
    }

    private static ClientType defaultClient(Utilisateur user) {
        var allowed = RoleCode.allowedClients(user.roleCodes());
        return allowed.contains(ClientType.WEB) || allowed.isEmpty() ? ClientType.WEB : ClientType.MOBILE;
    }

    private Utilisateur current() {
        Long id = CurrentUser.require().getId();
        return users.findById(id).orElseThrow(() -> new NotFoundException("User not found"));
    }
}
