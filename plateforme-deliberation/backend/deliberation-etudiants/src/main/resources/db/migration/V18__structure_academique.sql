-- =====================================================================
-- V18 : structure académique de chaque école (cycles, classes, semestres du cursus).
--
--  1. classe.ecole_id : l'école de la classe, recopiée du cycle par un déclencheur (les INSERT SQL
--     existants, comme DevDataInitializer, continuent donc de fonctionner sans changement).
--  2. Le nom d'une classe est unique DANS UNE ÉCOLE (et non plus dans toute la plateforme) :
--     SJI et SJM peuvent chacune avoir une classe "L1 Informatique".
--  3. semestre_cursus : les deux semestres de chaque niveau. Numéro dans le cursus (S1 à S10) =
--     2 x (numéro du niveau - 1) + rang ; il est calculé, pas stocké, pour suivre un changement
--     de numéro de niveau. À ne pas confondre avec "semestre" (les deux semestres d'une année).
-- Aucune ligne existante n'est supprimée ni modifiée (hors la nouvelle colonne ecole_id).
-- =====================================================================

-- 1. ecole_id sur classe
ALTER TABLE classe ADD COLUMN ecole_id BIGINT REFERENCES ecole(id);

UPDATE classe c
   SET ecole_id = cy.ecole_id
  FROM cycle cy
 WHERE cy.id = c.cycle_id;

ALTER TABLE classe ALTER COLUMN ecole_id SET NOT NULL;

CREATE OR REPLACE FUNCTION classe_renseigner_ecole() RETURNS trigger AS $$
BEGIN
    SELECT ecole_id INTO NEW.ecole_id FROM cycle WHERE id = NEW.cycle_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_classe_ecole
    BEFORE INSERT OR UPDATE OF cycle_id ON classe
    FOR EACH ROW EXECUTE FUNCTION classe_renseigner_ecole();

-- 2. unicité du nom par école
ALTER TABLE classe DROP CONSTRAINT IF EXISTS classe_libelle_key;
CREATE UNIQUE INDEX ux_classe_ecole_libelle ON classe (ecole_id, lower(libelle));

-- 3. semestres du cursus
CREATE TABLE semestre_cursus (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    niveau_id  BIGINT      NOT NULL REFERENCES niveau(id) ON DELETE CASCADE,
    rang       SMALLINT    NOT NULL CHECK (rang IN (1, 2)),
    libelle    VARCHAR(50) NOT NULL,
    UNIQUE (niveau_id, rang)
);

INSERT INTO semestre_cursus (niveau_id, rang, libelle)
SELECT n.id, r.rang, 'S' || (2 * (n.numero - 1) + r.rang)
  FROM niveau n
 CROSS JOIN (VALUES (1), (2)) AS r(rang)
ON CONFLICT DO NOTHING;
