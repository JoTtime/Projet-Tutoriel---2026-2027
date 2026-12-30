-- =====================================================================
-- V14 : isolation multi-établissement (multi-tenant en base unique).
--
-- Objectifs :
--  1. Rattacher explicitement chaque délibération à son école (ecole_id),
--     déduit de cycle.ecole_id, avec index (ecole_id, annee_academique_id).
--  2. Ajouter ecole_id (nullable pour les événements globaux plateforme)
--     sur audit_log pour permettre une consultation d'audit strictement
--     cloisonnée par établissement (PB-46).
-- =====================================================================

-- 1. ecole_id direct sur deliberation (dénormalisation tenant sûre + index)
ALTER TABLE deliberation
    ADD COLUMN IF NOT EXISTS ecole_id BIGINT REFERENCES ecole(id);

UPDATE deliberation d
   SET ecole_id = c.ecole_id
  FROM cycle c
 WHERE c.id = d.cycle_id
   AND d.ecole_id IS NULL;

ALTER TABLE deliberation
    ALTER COLUMN ecole_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS ix_deliberation_ecole_annee
    ON deliberation (ecole_id, annee_academique_id);

-- 2. ecole_id sur audit_log (aucun UPDATE sur les lignes existantes : trigger immuable)
ALTER TABLE audit_log
    ADD COLUMN IF NOT EXISTS ecole_id BIGINT REFERENCES ecole(id);

CREATE INDEX IF NOT EXISTS ix_audit_ecole_date
    ON audit_log (ecole_id, cree_le DESC);
