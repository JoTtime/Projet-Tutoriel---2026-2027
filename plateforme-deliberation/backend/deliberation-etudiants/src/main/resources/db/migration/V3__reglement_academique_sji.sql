-- =====================================================================
-- V3 : ajustements du schéma d'après le règlement académique SJI
--      (cycle ingénieur, années 3 à 5, approuvé le 16/12/2025) et le cahier des charges.
-- Ajoute : coefficients d'EC, évaluations supplémentaires (MID, TD, stages...), absences,
--          inscription annuelle (redoublement, niveau d'anglais), paramètres, barème MGP,
--          tables de résultats par EC / semestre, décisions du comité de progression.
-- =====================================================================

-- --- Structure académique ---------------------------------------------
-- Rang du semestre dans l'année (S1 ou S2). Deux semestres par année.
ALTER TABLE semestre ADD COLUMN rang SMALLINT CHECK (rang IN (1, 2));

-- Une classe appartient à une filière même sans spécialité (tronc commun, niveaux 3 et 4).
ALTER TABLE classe ADD COLUMN filiere_id BIGINT REFERENCES filiere(id);
UPDATE classe c SET filiere_id = s.filiere_id FROM specialite s WHERE s.id = c.specialite_id;

-- Seuil de validation propre à une UE (ex. stage : 12/20). NULL = paramètre général (10/20).
ALTER TABLE ue ADD COLUMN seuil_validation NUMERIC(4,2) CHECK (seuil_validation BETWEEN 0 AND 20);

-- Une UE contient 1 à 4 EC ; la note d'UE est la moyenne des EC pondérée par le coefficient.
ALTER TABLE ec ADD COLUMN coefficient NUMERIC(4,2) NOT NULL DEFAULT 1 CHECK (coefficient > 0);
ALTER TABLE ec ADD COLUMN categorie VARCHAR(25)
    CHECK (categorie IN ('SCIENTIFIQUE_TECHNIQUE','TECHNIQUES_METHODES','LANGUES',
                         'COMMUNICATION','MANAGEMENT','STAGE','HUMANITES'));

CREATE INDEX ix_inscrit_enseignement ON inscrit (enseignement_id);

-- --- Évaluations et notes ------------------------------------------------
-- CC contrôle continu, TP travaux pratiques, TD travaux dirigés, MID examen de mi-semestre,
-- PRJ projet, SN session normale (examen final), RAT rattrapage (remplace SN),
-- ENT / RAP / SOU : note entreprise, rapport, soutenance (stages).
ALTER TABLE type_evaluation DROP CONSTRAINT type_evaluation_libelle_check;
ALTER TABLE type_evaluation ADD CONSTRAINT type_evaluation_libelle_check
    CHECK (libelle IN ('CC','TP','TD','MID','PRJ','SN','RAT','ENT','RAP','SOU'));

ALTER TABLE note DROP CONSTRAINT note_description_check;
ALTER TABLE note ADD CONSTRAINT note_description_check
    CHECK (description IN ('CC','TP','TD','MID','PRJ','SN','RAT','ENT','RAP','SOU'));

-- Une absence compte 0/20 dans les calculs mais ne s'affiche pas comme note (règlement III.3).
ALTER TABLE note ADD COLUMN absent BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE note ADD CONSTRAINT note_absent_check CHECK (NOT absent OR valeur = 0);

-- --- Inscription annuelle ------------------------------------------------------
CREATE TABLE inscription_annuelle (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    etudiant_id          BIGINT NOT NULL REFERENCES etudiant(id),
    annee_academique_id  BIGINT NOT NULL REFERENCES annee_academique(id),
    classe_id            BIGINT NOT NULL REFERENCES classe(id),
    niveau               SMALLINT NOT NULL CHECK (niveau BETWEEN 1 AND 5),
    redoublant           BOOLEAN NOT NULL DEFAULT FALSE,
    niveau_anglais       VARCHAR(2) CHECK (niveau_anglais IN ('A1','A2','B1','B2','C1','C2')),
    UNIQUE (etudiant_id, annee_academique_id)
);
CREATE INDEX ix_inscription_annuelle_classe ON inscription_annuelle (annee_academique_id, classe_id);

-- --- Paramètres académiques (rien en dur dans le code) -------------------------
CREATE TABLE parametre_academique (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code         VARCHAR(40) NOT NULL,
    ecole_id     BIGINT REFERENCES ecole(id),          -- NULL = valeur commune
    valeur       NUMERIC(8,2) NOT NULL,
    description  VARCHAR(300) NOT NULL
);
CREATE UNIQUE INDEX ux_parametre ON parametre_academique (code, COALESCE(ecole_id, 0));

INSERT INTO parametre_academique (code, valeur, description) VALUES
    ('SEUIL_ELIMINATOIRE',        7,    'Note d''EC strictement inférieure : éliminatoire (III.4)'),
    ('SEUIL_VALIDATION_UE',       10,   'Condition 1 : UE >= 10/20 et aucun EC éliminatoire -> CA'),
    ('SEUIL_COMPENSATION_UE',     7,    'Condition 2 : UE >= 7/20, aucun EC éliminatoire et MGP semestre >= seuil -> CPC'),
    ('MGP_MIN_COMPENSATION',      2.00, 'MGP semestriel minimal /4 pour la compensation (CPC)'),
    ('SEUIL_VALIDATION_STAGE',    12,   'Un stage dont la note finale est < 12/20 est invalidé (III.13)'),
    ('SEUIL_RATTRAPAGE_EC',       10,   'Un EC < 10/20 d''une UE NC peut être présenté au rattrapage (III.5)'),
    ('CREDITS_PAR_SEMESTRE',      30,   'Total de crédits des UE d''un semestre'),
    ('NB_MAX_REDOUBLEMENTS',      1,    'Un seul redoublement dans le cycle ingénieur (III.6)'),
    ('DECIMALES_MOYENNE',         2,    'Les notes d''EC et d''UE sont arrondies à 2 décimales avant comparaison');

-- --- Barème MGP (grade point average /4) : [note_min ; note_max[ ----------------
CREATE TABLE bareme_mgp (
    note_min  NUMERIC(4,2) PRIMARY KEY,
    note_max  NUMERIC(5,2) NOT NULL,                    -- exclusif ; 20.01 pour inclure 20
    mgp       NUMERIC(3,1) NOT NULL,
    grade     VARCHAR(2)   NOT NULL
);
INSERT INTO bareme_mgp (note_min, note_max, mgp, grade) VALUES
    (18, 20.01, 4.0, 'A+'), (16, 18, 3.7, 'A'),  (14, 16, 3.3, 'B+'), (13, 14, 3.0, 'B'),
    (12, 13, 2.7, 'B-'),    (11, 12, 2.3, 'C+'), (10, 11, 2.0, 'C'),  (9, 10, 1.7, 'C-'),
    (8, 9, 1.3, 'D'),       (6, 8, 1.0, 'E'),    (0, 6, 0.0, 'F');

-- --- Résultats calculés ---------------------------------------------------------
ALTER TABLE resultat_ue ADD COLUMN mention VARCHAR(3) CHECK (mention IN ('CA','CPC','NC'));
ALTER TABLE resultat_ue ADD COLUMN mgp NUMERIC(3,1);
ALTER TABLE resultat_ue ADD COLUMN grade VARCHAR(2);

CREATE TABLE resultat_ec (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    etudiant_id          BIGINT NOT NULL REFERENCES etudiant(id),
    enseignement_id      BIGINT NOT NULL REFERENCES enseignement(id),
    annee_academique_id  BIGINT NOT NULL REFERENCES annee_academique(id),
    moyenne              NUMERIC(5,2) NOT NULL CHECK (moyenne BETWEEN 0 AND 20),
    eliminatoire         BOOLEAN NOT NULL DEFAULT FALSE,
    apres_rattrapage     BOOLEAN NOT NULL DEFAULT FALSE,
    calcule_le           TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (etudiant_id, enseignement_id, annee_academique_id)
);

CREATE TABLE resultat_semestre (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    etudiant_id        BIGINT NOT NULL REFERENCES etudiant(id),
    semestre_id        BIGINT NOT NULL REFERENCES semestre(id),
    niveau             SMALLINT NOT NULL CHECK (niveau BETWEEN 1 AND 5),
    mgp                NUMERIC(4,2) NOT NULL CHECK (mgp BETWEEN 0 AND 4),
    credits_possibles  SMALLINT NOT NULL CHECK (credits_possibles >= 0),
    credits_acquis     SMALLINT NOT NULL CHECK (credits_acquis >= 0),
    calcule_le         TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (etudiant_id, semestre_id, niveau)
);

ALTER TABLE proposition ADD COLUMN mgp_annuel NUMERIC(4,2) CHECK (mgp_annuel BETWEEN 0 AND 4);
ALTER TABLE proposition ADD COLUMN rang INTEGER CHECK (rang >= 1);

-- --- Décisions du comité de progression (annexe I) --------------------------------
-- ADMIS (100 % des crédits), AUTORISE (passage avec UE/EC à reprendre), REDOUBLE,
-- DEMISSION, ANNEE_SABBATIQUE, EXCLUSION, plus les états du cahier des charges.
ALTER TABLE decision_jury DROP CONSTRAINT decision_jury_decision_check;
ALTER TABLE decision_jury ADD CONSTRAINT decision_jury_decision_check
    CHECK (decision IN ('ADMIS','ADMIS_APRES_RATTRAPAGE','SOUS_CONDITION','A_DELIBERER','AJOURNE',
                        'BLOQUE_POUR_DETTE','AUTORISE','REDOUBLE','DEMISSION','ANNEE_SABBATIQUE','EXCLUSION'));

-- --- Règles de passage : niveau d'anglais (A1=1 ... C2=6) ----------------------------
ALTER TABLE condition_regle DROP CONSTRAINT condition_regle_variable_check;
ALTER TABLE condition_regle ADD CONSTRAINT condition_regle_variable_check
    CHECK (variable IN ('CREDITS_ANNUELS','CREDITS_CUMULES','DETTE_NIVEAU','DETTE_TOTALE',
                        'MOYENNE_MIN','UE_OBLIGATOIRE','NIVEAU_ANGLAIS'));
