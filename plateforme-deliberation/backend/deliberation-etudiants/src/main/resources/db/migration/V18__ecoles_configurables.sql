-- =====================================================================
-- V18 : une école se crée et se configure depuis l'application (PB-64)
--  - actif          : une école désactivée garde toutes ses données, mais ses membres ne se connectent plus
--  - couleur        : couleur principale des écrans de l'école, choisie dans une liste dont le contraste est vérifié
--  - domaine_email  : domaine des adresses de l'école ; il était écrit dans le code pour SJI et SJM
--  - email, telephone, adresse : contacts de l'école
--  - ecole_logo     : logo de l'école, à part pour ne pas être lu à chaque requête
--  - MANAGE_SCHOOLS : nouvelle permission, donnée aux rôles partagés qui gèrent déjà les comptes
-- Aucune ligne n'est supprimée. SJI garde le bleu et SJM le rouge.
-- =====================================================================
ALTER TABLE ecole
    ADD COLUMN actif         BOOLEAN      NOT NULL DEFAULT TRUE,
    ADD COLUMN couleur       VARCHAR(10)  NOT NULL DEFAULT 'BLUE',
    ADD COLUMN domaine_email VARCHAR(100),
    ADD COLUMN email         VARCHAR(150),
    ADD COLUMN telephone     VARCHAR(30),
    ADD COLUMN adresse       VARCHAR(200),
    ADD CONSTRAINT ck_ecole_couleur CHECK (couleur IN ('BLUE', 'RED', 'GREEN', 'TEAL', 'ORANGE', 'PLUM'));

CREATE UNIQUE INDEX ux_ecole_domaine_email ON ecole (LOWER(domaine_email));

UPDATE ecole SET domaine_email = 'saintjeaningenieur' WHERE code = 'SJI';
UPDATE ecole SET domaine_email = 'saintjeanmanagement', couleur = 'RED' WHERE code = 'SJM';

CREATE TABLE ecole_logo (
    ecole_id  BIGINT PRIMARY KEY REFERENCES ecole(id),
    type      VARCHAR(20) NOT NULL CHECK (type IN ('image/png', 'image/jpeg', 'image/webp')),
    contenu   BYTEA       NOT NULL
);

INSERT INTO role_permission (role_id, permission)
SELECT rp.role_id, 'MANAGE_SCHOOLS'
  FROM role_permission rp JOIN role r ON r.id = rp.role_id
 WHERE rp.permission = 'MANAGE_USERS' AND r.ecole_id IS NULL
ON CONFLICT DO NOTHING;
