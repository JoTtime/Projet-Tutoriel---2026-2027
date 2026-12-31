-- =====================================================================
-- V17 : les rôles se gèrent depuis l'application (PB-63)
--  - actif        : un rôle désactivé ne donne plus aucune permission et ne peut plus être attribué
--  - ecole_id     : école propriétaire du rôle ; NULL = rôle partagé par toutes les écoles
--  - MANAGE_ROLES : nouvelle permission, donnée aux rôles qui gèrent déjà les comptes
-- Aucune ligne n'est supprimée et aucune valeur existante ne change.
-- =====================================================================
ALTER TABLE role
    ADD COLUMN actif    BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN ecole_id BIGINT  REFERENCES ecole(id);

CREATE INDEX ix_role_ecole ON role (ecole_id);

INSERT INTO role_permission (role_id, permission)
SELECT role_id, 'MANAGE_ROLES' FROM role_permission WHERE permission = 'MANAGE_USERS'
ON CONFLICT DO NOTHING;
