-- V11 - Années académiques et leurs deux semestres (PB-10, F01, UC-04).
--
-- Règlement SJI : une année compte deux semestres, le semestre 1 de septembre/octobre à février/mars,
-- le semestre 2 de février/mars à juin/juillet. S1 à S10 numérotent les semestres du cursus
-- (niveau + rang), pas ceux d'une année : une année ne porte donc que les rangs 1 et 2.
--
-- Les règles sont vérifiées par AcademicYearService ; les contraintes ci-dessous en sont le filet de sécurité
-- (accès concurrents, scripts SQL comme database/seed).

-- 1. Une année a toujours ses dates.
ALTER TABLE annee_academique
    ALTER COLUMN date_debut SET NOT NULL,
    ALTER COLUMN date_fin   SET NOT NULL;

-- 2. Libellé "AAAA-AAAA" (seconde année = première + 1) ; le début tombe dans la première année du libellé,
--    la fin dans la seconde. Le CASE évite toute conversion d'un libellé mal formé.
ALTER TABLE annee_academique
    ADD CONSTRAINT ck_annee_libelle CHECK (
        CASE WHEN libelle ~ '^[0-9]{4}-[0-9]{4}$'
             THEN substr(libelle, 6, 4)::int = substr(libelle, 1, 4)::int + 1
              AND EXTRACT(YEAR FROM date_debut)::int = substr(libelle, 1, 4)::int
              AND EXTRACT(YEAR FROM date_fin)::int   = substr(libelle, 6, 4)::int
             ELSE FALSE
        END);

-- 3. Une seule année ouverte à la fois.
CREATE UNIQUE INDEX ux_annee_une_seule_ouverte ON annee_academique (statut) WHERE statut = 'OUVERTE';

-- 4. Deux semestres par année : rang 1 ou 2, chacun une seule fois, avec des dates facultatives
--    (les semestres déjà chargés n'en ont pas ; l'administrateur les complète).
ALTER TABLE semestre
    ALTER COLUMN rang SET NOT NULL,
    ADD COLUMN date_debut DATE,
    ADD COLUMN date_fin   DATE,
    ADD CONSTRAINT uq_semestre_annee_rang UNIQUE (annee_academique_id, rang),
    ADD CONSTRAINT ck_semestre_dates CHECK (
        (date_debut IS NULL AND date_fin IS NULL)
        OR (date_debut IS NOT NULL AND date_fin IS NOT NULL AND date_fin > date_debut));
