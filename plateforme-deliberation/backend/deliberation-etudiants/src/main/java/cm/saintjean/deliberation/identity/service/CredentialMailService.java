package cm.saintjean.deliberation.identity.service;

import cm.saintjean.deliberation.identity.entity.Utilisateur;
import jakarta.annotation.PreDestroy;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * The e-mail that hands the temporary password of a new or reset account to its owner (A1, A3).
 * The password is random, exists only in this e-mail and as a hash in the database, and is never
 * shown to the administrator.
 *
 * The message is written inside the business transaction (the data is still loaded) but SENT only after
 * the transaction has committed, on a separate thread: an e-mail never leaves for an account that was
 * rolled back, and a slow or failing SMTP server cannot hold the database transaction or the HTTP request
 * (a 1000-user import used to wait up to 5 s per user). The methods return true when the e-mail was queued
 * (e-mail enabled and an address present). A failed delivery is logged; the administrator then uses
 * "Reset password" to send a new one.
 */
@Service
public class CredentialMailService {

    private static final Logger LOG = LoggerFactory.getLogger(CredentialMailService.class);

    private final ObjectProvider<JavaMailSender> sender;
    private final boolean enabled;
    private final String from;
    private final String appUrl;
    /** One thread: mails leave one after another, which also keeps a large import below the SMTP rate limits. */
    private final ExecutorService executor = Executors.newSingleThreadExecutor(runnable -> {
        Thread thread = new Thread(runnable, "credential-mail");
        thread.setDaemon(true);
        return thread;
    });

    public CredentialMailService(ObjectProvider<JavaMailSender> sender,
                                 @Value("${app.mail.enabled:false}") boolean enabled,
                                 @Value("${app.mail.from:no-reply@saintjean.cm}") String from,
                                 @Value("${app.web-url:http://localhost:4200}") String appUrl) {
        this.sender = sender;
        this.enabled = enabled;
        this.from = from;
        this.appUrl = appUrl;
    }

    public boolean sendWelcome(Utilisateur user, String password) {
        return send(user, "Delibero - votre compte a été créé / your account has been created", password, true);
    }

    public boolean sendReset(Utilisateur user, String password) {
        return send(user, "Delibero - mot de passe réinitialisé / password reset", password, false);
    }

    /** The "Forgot password?" e-mail: a single-use link to the web application, valid for a short time. */
    public boolean sendPasswordReset(Utilisateur user, String link, long validMinutes) {
        String fullName = user.getPrenom() + " " + user.getNom();
        String body = "Bonjour " + fullName + ",\n\n"
            + "Une réinitialisation du mot de passe de votre compte Delibero a été demandée.\n\n"
            + "Pour choisir un nouveau mot de passe, ouvrez ce lien (valable " + validMinutes + " minutes, une seule fois) :\n"
            + link + "\n\n"
            + "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe actuel reste inchangé.\n\n"
            + "------------------------------------------------------------\n\n"
            + "Hello " + fullName + ",\n\n"
            + "A password reset was requested for your Delibero account.\n\n"
            + "To choose a new password, open this link (valid for " + validMinutes + " minutes, single use):\n"
            + link + "\n\n"
            + "If you did not ask for this, ignore this message: your current password stays unchanged.\n\n"
            + "Delibero - Saint Jean\n";
        return queue(user, "Delibero - réinitialisation du mot de passe / password reset", body);
    }

    private boolean send(Utilisateur user, String subject, String password, boolean created) {
        String fullName = user.getPrenom() + " " + user.getNom();
        String school = String.join(", ", user.ecoleCodes());
        String roles = String.join(", ", user.roleCodes());
        String body = "Bonjour " + fullName + ",\n\n"
            + (created ? "Un compte Delibero vient d'être créé pour vous." : "Votre mot de passe Delibero a été réinitialisé.") + "\n\n"
            + "  Adresse de connexion : " + appUrl + "\n"
            + "  Identifiant          : " + user.getEmail() + "\n"
            + "  Mot de passe temporaire : " + password + "\n"
            + "  École                : " + school + "\n"
            + "  Rôle(s)              : " + roles + "\n\n"
            + "IMPORTANT : ce mot de passe est temporaire et à usage unique. Changez-le dès votre première "
            + "connexion (il vous sera demandé), puis à tout moment depuis votre profil. Ne le communiquez à personne.\n\n"
            + "------------------------------------------------------------\n\n"
            + "Hello " + fullName + ",\n\n"
            + (created ? "A Delibero account has just been created for you." : "Your Delibero password has been reset.") + "\n\n"
            + "  Sign-in address  : " + appUrl + "\n"
            + "  Username         : " + user.getEmail() + "\n"
            + "  Temporary password : " + password + "\n"
            + "  School           : " + school + "\n"
            + "  Role(s)          : " + roles + "\n\n"
            + "IMPORTANT: this is a temporary, single-use password. Please change it at your first sign-in (you will be asked to), "
            + "and at any time from your profile. Do not share it with anyone.\n\n"
            + "Delibero - Saint Jean\n";
        return queue(user, subject, body);
    }

    /** Queues the message: it is sent after the current transaction commits, on the mail thread. */
    private boolean queue(Utilisateur user, String subject, String body) {
        JavaMailSender mailSender = sender.getIfAvailable();
        if (!enabled || mailSender == null || user.getEmail() == null || user.getEmail().isBlank()) {
            LOG.warn("E-mail '{}' NOT sent to {}: app.mail.enabled={}, mail sender configured={}, address present={}",
                subject, mask(user.getEmail()), enabled, mailSender != null,
                user.getEmail() != null && !user.getEmail().isBlank());
            return false;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(user.getEmail());
        message.setSubject(subject);
        message.setText(body);
        String login = user.getLogin();
        Runnable delivery = () -> deliver(mailSender, message, login, subject);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    executor.execute(delivery);
                }
            });
        } else {
            executor.execute(delivery);
        }
        return true;
    }

    private static void deliver(JavaMailSender mailSender, SimpleMailMessage message, String login, String subject) {
        try {
            mailSender.send(message);
            LOG.info("E-mail '{}' sent to {}", subject, mask(login));
        } catch (RuntimeException ex) {
            // the SMTP answer is usually in the cause, e.g. "535 Username and Password not accepted" (wrong app password)
            Throwable root = ex;
            while (root.getCause() != null && root.getCause() != root) {
                root = root.getCause();
            }
            LOG.warn("E-mail '{}' to {} FAILED: {} / {}", subject, mask(login), ex.getMessage(), root.getMessage());
        }
    }

    /** j.doe@gmail.com -> j***@gmail.com (the logs show who, not the whole address). */
    static String mask(String address) {
        if (address == null || address.isBlank()) {
            return "(none)";
        }
        int at = address.indexOf('@');
        return at <= 1 ? address.charAt(0) + "***" + (at > 0 ? address.substring(at) : "") : address.charAt(0) + "***" + address.substring(at);
    }

    @PreDestroy
    void shutdown() {
        executor.shutdown();
    }
}
