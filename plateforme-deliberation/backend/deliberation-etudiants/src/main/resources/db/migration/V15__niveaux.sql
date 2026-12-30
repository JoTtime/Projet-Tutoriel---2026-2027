-- =====================================================================
-- V15 : niveaux configurables par école (ajout, modification, suppression).
--
-- Remplace la liste figée 1..5 côté interface par une table niveau
-- cloisonnée par établissement (ecole_id).
-- =====================================================================

CREATE TABLE IF NOT EXISTS niveau (
    id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ecole_id  BIGINT       NOT NULL REFERENCES ecole(id),
    numero    SMALLINT     NOT NULL CHECK (numero > 0),
    libelle   VARCHAR(100) NOT NULL,
    UNIQUE (ecole_id, numero),
    UNIQUE (ecole_id, libelle)
);

CREATE INDEX IF NOT EXISTS ix_niveau_ecole ON niveau (ecole_id, numero);

-- Niveaux par défaut (1 à 5) pour chaque école existante
INSERT INTO niveau (ecole_id, numero, libelle)
SELECT e.id, n.numero, n.libelle
  FROM ecole e
 CROSS JOIN (VALUES
     (1, 'Level 1'),
     (2, 'Level 2'),
     (3, 'Level 3'),
     (4, 'Level 4'),
     (5, 'Level 5')
 ) AS n(numero, libelle)
ON CONFLICT DO NOTHING;

-- Assouplit la contrainte classe.niveau pour autoriser les niveaux > 5 ajoutés par l'administrateur
ALTER TABLE classe DROP CONSTRAINT IF EXISTS classe_niveau_check;
ALTER TABLE classe ADD CONSTRAINT classe_niveau_check CHECK (niveau > 0);
