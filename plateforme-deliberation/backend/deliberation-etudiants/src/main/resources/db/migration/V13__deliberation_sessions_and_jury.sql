-- =====================================================================
-- V13 : sessions de délibération (v5) et désignation du jury (PB-28, UC-13).
--
-- Alignements avec le backlog produit v5 (README §7, PB-28) :
--  1. Cycle de vie : OUVERTE -> PRE_DELIBEREE -> EN_RATTRAPAGE -> CLOTUREE -> ROUVERTE -> ARCHIVEE.
--     La colonne statut passe de VARCHAR(12) à VARCHAR(20) (ainsi que la variable du déclencheur
--     fn_delib_cloturee_verrou) pour accepter PRE_DELIBEREE et EN_RATTRAPAGE (13 caractères).
--  2. Une session par classe (cohorte) et par année académique : ajout de classe_id et
--     remplacement de l'unicité (annee, filiere, cycle, niveau) par (annee, classe).
--     classe_id reste nullable uniquement pour préserver d'éventuelles lignes antérieures ;
--     toute nouvelle session ouverte via PB-28 renseigne obligatoirement classe_id.
--  3. Table deliberation_jury : membres et exactement un président (index unique partiel)
--     choisis parmi les utilisateurs jury de l'école de la session.
-- =====================================================================

-- 1. Cycle de vie v5 sur deliberation.statut
ALTER TABLE deliberation
    DROP CONSTRAINT IF EXISTS deliberation_statut_check;

ALTER TABLE deliberation
    ALTER COLUMN statut TYPE VARCHAR(20),
    ALTER COLUMN statut SET DEFAULT 'OUVERTE';

UPDATE deliberation SET statut = 'OUVERTE'  WHERE statut IN ('PREPARATION', 'EN_COURS');
UPDATE deliberation SET statut = 'CLOTUREE' WHERE statut = 'VALIDEE';

ALTER TABLE deliberation
    ADD CONSTRAINT deliberation_statut_check
    CHECK (statut IN ('OUVERTE', 'PRE_DELIBEREE', 'EN_RATTRAPAGE', 'CLOTUREE', 'ROUVERTE', 'ARCHIVEE'));

-- Le déclencheur de verrou doit déclarer v_statut en VARCHAR(20) et verrouiller CLOTUREE et ARCHIVEE.
CREATE OR REPLACE FUNCTION fn_delib_cloturee_verrou() RETURNS trigger AS $$
DECLARE
    v_delib_id BIGINT;
    v_statut   VARCHAR(20);
BEGIN
    IF TG_TABLE_NAME = 'proposition' THEN
        v_delib_id := NEW.deliberation_id;
    ELSE  -- decision_jury
        SELECT deliberation_id INTO v_delib_id FROM proposition WHERE id = NEW.proposition_id;
    END IF;
    SELECT statut INTO v_statut FROM deliberation WHERE id = v_delib_id;
    IF v_statut IN ('CLOTUREE', 'ARCHIVEE') THEN
        RAISE EXCEPTION 'Délibération % clôturée ou archivée : modification interdite', v_delib_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2. Rattachement à la classe (cohorte) : une seule session par classe et par année académique
ALTER TABLE deliberation
    ADD COLUMN IF NOT EXISTS classe_id BIGINT REFERENCES classe(id);

ALTER TABLE deliberation
    DROP CONSTRAINT IF EXISTS deliberation_annee_academique_id_filiere_id_cycle_id_niveau_key;

CREATE UNIQUE INDEX IF NOT EXISTS ux_deliberation_annee_classe
    ON deliberation (annee_academique_id, classe_id)
    WHERE classe_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS ix_deliberation_annee
    ON deliberation (annee_academique_id);

CREATE INDEX IF NOT EXISTS ix_deliberation_classe
    ON deliberation (classe_id);

-- 3. Désignation du jury (membres et président)
CREATE TABLE deliberation_jury (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    deliberation_id  BIGINT      NOT NULL REFERENCES deliberation(id) ON DELETE CASCADE,
    utilisateur_id   BIGINT      NOT NULL REFERENCES utilisateur(id),
    role_jury        VARCHAR(15) NOT NULL CHECK (role_jury IN ('PRESIDENT', 'MEMBRE')),
    designe_par      BIGINT      REFERENCES utilisateur(id),
    designe_le       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (deliberation_id, utilisateur_id)
);

-- Au plus un président par session (le service impose exactement un président).
CREATE UNIQUE INDEX ux_deliberation_un_president
    ON deliberation_jury (deliberation_id)
    WHERE role_jury = 'PRESIDENT';

CREATE INDEX ix_deliberation_jury_utilisateur
    ON deliberation_jury (utilisateur_id);
