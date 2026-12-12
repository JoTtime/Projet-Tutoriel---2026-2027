-- =====================================================================
-- V8 : matrice des permissions (design, table 7) et jetons révocables
--  - role_permission : la matrice est une donnée, pas du code (NFR-01)
--  - version_jeton   : un changement ou une réinitialisation de mot de passe
--                      invalide tous les jetons déjà émis (A1)
-- Le rôle PRESIDENT reçoit aussi les permissions du rôle JURY (le président
-- inclut les permissions du membre du jury).
-- =====================================================================
ALTER TABLE utilisateur
    ADD COLUMN version_jeton INTEGER NOT NULL DEFAULT 0;

CREATE TABLE role_permission (
    role_id    BIGINT      NOT NULL REFERENCES role(id) ON DELETE CASCADE,
    permission VARCHAR(40) NOT NULL,
    PRIMARY KEY (role_id, permission)
);

INSERT INTO role_permission (role_id, permission)
SELECT r.id, p.permission
FROM role r
JOIN (VALUES
    ('ADMIN',        'MANAGE_USERS'),
    ('ADMIN',        'MANAGE_REFERENCE_DATA'),
    ('ADMIN',        'MANAGE_RULES'),
    ('ADMIN',        'EXECUTE_REOPENING'),
    ('ADMIN',        'VIEW_STATISTICS'),

    ('GESTIONNAIRE', 'IMPORT_MARKS'),
    ('GESTIONNAIRE', 'CORRECT_MARK'),
    ('GESTIONNAIRE', 'ENTER_RESIT'),
    ('GESTIONNAIRE', 'OPEN_DELIBERATION'),
    ('GESTIONNAIRE', 'RUN_PRE_DELIBERATION'),
    ('GESTIONNAIRE', 'VIEW_STUDENT_FILE'),
    ('GESTIONNAIRE', 'GENERATE_PV'),
    ('GESTIONNAIRE', 'VIEW_STATISTICS'),
    ('GESTIONNAIRE', 'VIEW_ARCHIVES'),

    ('JURY',         'VIEW_STUDENT_FILE'),
    ('JURY',         'DECIDE'),
    ('JURY',         'VIEW_STATISTICS'),

    ('PRESIDENT',    'VIEW_STUDENT_FILE'),
    ('PRESIDENT',    'DECIDE'),
    ('PRESIDENT',    'VIEW_STATISTICS'),
    ('PRESIDENT',    'SET_THRESHOLD'),
    ('PRESIDENT',    'ADJUST_PARAMETERS'),
    ('PRESIDENT',    'CLOSE'),
    ('PRESIDENT',    'REQUEST_REOPENING'),

    ('AUDITEUR',     'VIEW_STUDENT_FILE'),
    ('AUDITEUR',     'VIEW_STATISTICS'),
    ('AUDITEUR',     'VIEW_AUDIT'),
    ('AUDITEUR',     'VIEW_ARCHIVES')
) AS p(role_code, permission) ON p.role_code = r.code;

-- ---------------------------------------------------------------------
-- Fin du mot de passe par défaut partagé (A3).
-- Les comptes créés avant cette version et jamais activés (doit_changer_mdp = TRUE) ont encore le
-- mot de passe par défaut connu de tous. On le rend inutilisable : la valeur ci-dessous n'est pas
-- un hash BCrypt valide, donc aucune saisie ne la correspond. L'administrateur utilise ensuite
-- « Réinitialiser le mot de passe » : un mot de passe aléatoire est envoyé par e-mail.
-- ---------------------------------------------------------------------
UPDATE utilisateur
SET mot_de_passe = '!VOIDED-RESET-REQUIRED!',
    version_jeton = version_jeton + 1
WHERE doit_changer_mdp = TRUE;
