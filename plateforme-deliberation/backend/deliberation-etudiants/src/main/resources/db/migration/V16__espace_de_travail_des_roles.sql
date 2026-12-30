-- =====================================================================
-- V16 : l'espace de travail de chaque rôle devient une donnée (PB-02)
--  - client       : application du rôle (NFR-11), WEB ou MOBILE
--  - page_accueil : page ouverte après la connexion
--  - menu         : entrées du menu, séparées par des virgules, dans l'ordre d'affichage
--  - priorite     : le plus petit nombre passe en premier quand un compte a plusieurs rôles
-- Ces valeurs étaient écrites dans le code (énumération RoleCode). Aucune valeur ne change.
-- =====================================================================
ALTER TABLE role
    ADD COLUMN client       VARCHAR(10)  NOT NULL DEFAULT 'WEB',
    ADD COLUMN page_accueil VARCHAR(100) NOT NULL DEFAULT '/profile',
    ADD COLUMN menu         VARCHAR(255) NOT NULL DEFAULT '',
    ADD COLUMN priorite     INTEGER      NOT NULL DEFAULT 100,
    ADD CONSTRAINT ck_role_client CHECK (client IN ('WEB', 'MOBILE'));

UPDATE role r
SET client = v.client, page_accueil = v.page_accueil, menu = v.menu, priorite = v.priorite
FROM (VALUES
    ('ADMIN',        'WEB',    '/administration', 'users,academic-years,programmes,validation-parameters,passage-rules', 10),
    ('PRESIDENT',    'MOBILE', '/tabs/home',      'deliberations,borderline-cases,closure,statistics',                   20),
    ('JURY',         'MOBILE', '/tabs/home',      'deliberations,student-files,decisions',                               30),
    ('GESTIONNAIRE', 'WEB',    '/academic',       'import-marks,pre-deliberation,reports',                               40),
    ('AUDITEUR',     'WEB',    '/audit',          'results,audit-trail,archives',                                        50)
) AS v(code, client, page_accueil, menu, priorite)
WHERE v.code = r.code;
