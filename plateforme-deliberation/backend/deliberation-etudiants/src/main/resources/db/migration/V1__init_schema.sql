-- =====================================================================
-- V1 : schéma initial de la plateforme de délibération
-- Cible : PostgreSQL 14+ (testé sur 16). Ne jamais modifier ce fichier
-- après fusion : créer V3__..., V4__... à la place.
-- Conventions : snake_case, clés techniques BIGINT identity, FK nommées
-- fk_<table>_<colonne>, contraintes CHECK pour les valeurs fermées.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. IDENTITÉ ET DROITS  (module identity)
-- ---------------------------------------------------------------------
CREATE TABLE role (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        VARCHAR(30)  NOT NULL UNIQUE,
    libelle     VARCHAR(100) NOT NULL
);

CREATE TABLE utilisateur (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    login         VARCHAR(60)  NOT NULL UNIQUE,
    mot_de_passe  VARCHAR(100) NOT NULL,              -- hash BCrypt, jamais en clair
    nom           VARCHAR(100) NOT NULL,
    prenom        VARCHAR(100) NOT NULL,
    email         VARCHAR(150) UNIQUE,
    actif         BOOLEAN      NOT NULL DEFAULT TRUE,
    cree_le       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE utilisateur_role (
    utilisateur_id BIGINT NOT NULL REFERENCES utilisateur(id) ON DELETE CASCADE,
    role_id        BIGINT NOT NULL REFERENCES role(id),
    PRIMARY KEY (utilisateur_id, role_id)
);

-- ---------------------------------------------------------------------
-- 2. STRUCTURE ACADÉMIQUE  (module academic)
-- ---------------------------------------------------------------------
CREATE TABLE annee_academique (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    libelle     VARCHAR(20) NOT NULL UNIQUE,           -- ex. 2025-2026
    date_debut  DATE,
    date_fin    DATE,
    statut      VARCHAR(15) NOT NULL DEFAULT 'PLANIFIEE'
                CHECK (statut IN ('PLANIFIEE','OUVERTE','CLOTUREE','ARCHIVEE')),
    CHECK (date_fin IS NULL OR date_debut IS NULL OR date_fin > date_debut)
);

CREATE TABLE semestre (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    libelle              VARCHAR(50) NOT NULL,
    annee_academique_id  BIGINT NOT NULL REFERENCES annee_academique(id),
    UNIQUE (annee_academique_id, libelle)
);

CREATE TABLE ecole (
    id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code     VARCHAR(10)  NOT NULL UNIQUE,             -- SJI, SJM
    libelle  VARCHAR(150) NOT NULL
);

CREATE TABLE cycle (
    id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ecole_id  BIGINT NOT NULL REFERENCES ecole(id),
    code      VARCHAR(20)  NOT NULL,                   -- LICENCE, MASTER, INGENIEUR
    libelle   VARCHAR(100) NOT NULL,
    UNIQUE (ecole_id, code)
);

CREATE TABLE filiere (
    id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ecole_id  BIGINT NOT NULL REFERENCES ecole(id),
    libelle   VARCHAR(150) NOT NULL,
    UNIQUE (ecole_id, libelle)
);

CREATE TABLE specialite (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    filiere_id  BIGINT NOT NULL REFERENCES filiere(id),
    libelle     VARCHAR(150) NOT NULL,
    UNIQUE (filiere_id, libelle)
);

CREATE TABLE classe (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    libelle        VARCHAR(100) NOT NULL UNIQUE,
    specialite_id  BIGINT REFERENCES specialite(id),
    cycle_id       BIGINT NOT NULL REFERENCES cycle(id),
    niveau         SMALLINT NOT NULL CHECK (niveau BETWEEN 1 AND 5)
);

CREATE TABLE etudiant (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    matricule  VARCHAR(30)  NOT NULL UNIQUE,
    nom        VARCHAR(100) NOT NULL,
    prenom     VARCHAR(100) NOT NULL,
    classe_id  BIGINT NOT NULL REFERENCES classe(id)
);

CREATE TABLE ue (
    id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code_ue  VARCHAR(30)  NOT NULL UNIQUE,
    libelle  VARCHAR(200) NOT NULL
);

CREATE TABLE ec (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code_ec        VARCHAR(30)  NOT NULL UNIQUE,
    libelle        VARCHAR(200) NOT NULL,
    niveau         SMALLINT NOT NULL CHECK (niveau BETWEEN 1 AND 5),
    specialite_id  BIGINT REFERENCES specialite(id),
    ue_id          BIGINT NOT NULL REFERENCES ue(id)
);

CREATE TABLE enseignement (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    libelle      VARCHAR(200) NOT NULL,
    semestre_id  BIGINT NOT NULL REFERENCES semestre(id),
    ec_id        BIGINT NOT NULL REFERENCES ec(id),
    credit       SMALLINT NOT NULL CHECK (credit > 0),
    UNIQUE (semestre_id, ec_id)
);

-- Un étudiant inscrit à un enseignement (« inscrit » du cahier des charges)
CREATE TABLE inscrit (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    etudiant_id      BIGINT NOT NULL REFERENCES etudiant(id),
    enseignement_id  BIGINT NOT NULL REFERENCES enseignement(id),
    libelle          VARCHAR(200),
    UNIQUE (etudiant_id, enseignement_id)
);

-- ---------------------------------------------------------------------
-- 3. ÉVALUATIONS ET NOTES  (modules academic / importer)
-- ---------------------------------------------------------------------
CREATE TABLE type_evaluation (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    libelle          VARCHAR(10) NOT NULL
                     CHECK (libelle IN ('CC','SN','TP','RAT')),
    pourcentage      NUMERIC(5,2) NOT NULL CHECK (pourcentage BETWEEN 0 AND 100),
    enseignement_id  BIGINT NOT NULL REFERENCES enseignement(id),
    UNIQUE (enseignement_id, libelle)
);

CREATE TABLE evaluation (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    libelle             VARCHAR(200) NOT NULL,
    description         VARCHAR(255),
    type_evaluation_id  BIGINT NOT NULL REFERENCES type_evaluation(id)
);

-- Lot d'import (fichier Excel ou synchronisation de la table data)
CREATE TABLE import_lot (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    annee_academique_id  BIGINT NOT NULL REFERENCES annee_academique(id),
    source               VARCHAR(10) NOT NULL CHECK (source IN ('EXCEL','BASE')),
    nom_fichier          VARCHAR(255),
    statut               VARCHAR(12) NOT NULL DEFAULT 'EN_COURS'
                         CHECK (statut IN ('EN_COURS','TERMINE','ECHEC','ANNULE')),
    nb_lignes            INTEGER NOT NULL DEFAULT 0,
    nb_erreurs           INTEGER NOT NULL DEFAULT 0,
    cree_par             BIGINT REFERENCES utilisateur(id),
    cree_le              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE import_anomalie (
    id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lot_id    BIGINT NOT NULL REFERENCES import_lot(id) ON DELETE CASCADE,
    ligne     INTEGER,
    type      VARCHAR(30) NOT NULL,                    -- ETUDIANT_INCONNU, NOTE_HORS_BORNES, DOUBLON...
    message   VARCHAR(500) NOT NULL
);

-- Table « data » du cahier des charges : une note par inscrit et par évaluation.
-- Les anciennes notes sont conservées (est_courante = FALSE), jamais écrasées.
CREATE TABLE note (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    inscrit_id        BIGINT NOT NULL REFERENCES inscrit(id),
    evaluation_id     BIGINT NOT NULL REFERENCES evaluation(id),
    description       VARCHAR(10) NOT NULL CHECK (description IN ('CC','SN','TP','RAT')),
    libelle           VARCHAR(200),
    valeur            NUMERIC(5,2) NOT NULL CHECK (valeur BETWEEN 0 AND 20),
    session           VARCHAR(12) NOT NULL DEFAULT 'NORMALE'
                      CHECK (session IN ('NORMALE','RATTRAPAGE')),
    est_courante      BOOLEAN NOT NULL DEFAULT TRUE,
    remplace_note_id  BIGINT REFERENCES note(id),
    import_lot_id     BIGINT REFERENCES import_lot(id),
    saisi_par         BIGINT REFERENCES utilisateur(id),
    saisi_le          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((description = 'RAT') = (session = 'RATTRAPAGE'))
);
-- une seule note courante par inscrit et par évaluation
CREATE UNIQUE INDEX ux_note_courante ON note (inscrit_id, evaluation_id) WHERE est_courante;
CREATE INDEX ix_note_inscrit ON note (inscrit_id);

-- ---------------------------------------------------------------------
-- 4. RÈGLES DE PASSAGE PARAMÉTRABLES  (module rules)
-- ---------------------------------------------------------------------
-- Une règle modifiée donne une NOUVELLE version : la version utilisée par une
-- délibération reste ainsi identifiable (cahier des charges §15).
CREATE TABLE regle_passage (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code                 VARCHAR(40) NOT NULL,
    version              INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    libelle              VARCHAR(200) NOT NULL,
    cycle_id             BIGINT NOT NULL REFERENCES cycle(id),
    filiere_id           BIGINT REFERENCES filiere(id),          -- NULL = toutes les filières du cycle
    niveau_depart        SMALLINT NOT NULL CHECK (niveau_depart BETWEEN 1 AND 5),
    annee_academique_id  BIGINT REFERENCES annee_academique(id), -- NULL = toutes les années
    active               BOOLEAN NOT NULL DEFAULT FALSE,
    cree_par             BIGINT REFERENCES utilisateur(id),
    cree_le              TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (code, version)
);
-- une seule règle active pour une même portée (cycle, niveau, filière, année)
CREATE UNIQUE INDEX ux_regle_active_portee ON regle_passage
    (cycle_id, niveau_depart, COALESCE(filiere_id, 0), COALESCE(annee_academique_id, 0))
    WHERE active;

-- Conditions : même groupe = ET ; groupes différents = OU.
CREATE TABLE condition_regle (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    regle_id         BIGINT NOT NULL REFERENCES regle_passage(id) ON DELETE CASCADE,
    groupe           SMALLINT NOT NULL DEFAULT 1,
    ordre            SMALLINT NOT NULL DEFAULT 1,
    variable         VARCHAR(30) NOT NULL
                     CHECK (variable IN ('CREDITS_ANNUELS','CREDITS_CUMULES','DETTE_NIVEAU',
                                         'DETTE_TOTALE','MOYENNE_MIN','UE_OBLIGATOIRE')),
    operateur        VARCHAR(2) NOT NULL CHECK (operateur IN ('>=','>','<=','<','=','<>')),
    valeur           NUMERIC(8,2) NOT NULL,
    niveau_cible     SMALLINT CHECK (niveau_cible BETWEEN 1 AND 5),   -- pour DETTE_NIVEAU
    ue_id            BIGINT REFERENCES ue(id),                         -- pour UE_OBLIGATOIRE
    CHECK (variable <> 'DETTE_NIVEAU'   OR niveau_cible IS NOT NULL),
    CHECK (variable <> 'UE_OBLIGATOIRE' OR ue_id IS NOT NULL)
);

-- ---------------------------------------------------------------------
-- 5. DÉLIBÉRATION, CALCULS, JURY  (modules deliberation / calculation / jury)
-- ---------------------------------------------------------------------
CREATE TABLE deliberation (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    annee_academique_id  BIGINT NOT NULL REFERENCES annee_academique(id),
    filiere_id           BIGINT NOT NULL REFERENCES filiere(id),
    cycle_id             BIGINT NOT NULL REFERENCES cycle(id),
    niveau               SMALLINT NOT NULL CHECK (niveau BETWEEN 1 AND 5),
    marge_credits        SMALLINT NOT NULL DEFAULT 0 CHECK (marge_credits >= 0), -- seuil exceptionnel
    statut               VARCHAR(12) NOT NULL DEFAULT 'PREPARATION'
                         CHECK (statut IN ('PREPARATION','EN_COURS','VALIDEE','CLOTUREE')),
    regle_passage_id     BIGINT REFERENCES regle_passage(id),   -- règle (version) appliquée
    cree_par             BIGINT REFERENCES utilisateur(id),
    cree_le              TIMESTAMPTZ NOT NULL DEFAULT now(),
    validee_par          BIGINT REFERENCES utilisateur(id),
    validee_le           TIMESTAMPTZ,
    cloturee_le          TIMESTAMPTZ,
    UNIQUE (annee_academique_id, filiere_id, cycle_id, niveau)
);

-- Résultat d'un étudiant pour une UE sur une année : une UE n'est créditée qu'une fois (T10)
CREATE TABLE resultat_ue (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    etudiant_id          BIGINT NOT NULL REFERENCES etudiant(id),
    ue_id                BIGINT NOT NULL REFERENCES ue(id),
    annee_academique_id  BIGINT NOT NULL REFERENCES annee_academique(id),
    niveau               SMALLINT NOT NULL CHECK (niveau BETWEEN 1 AND 5),
    moyenne              NUMERIC(5,2) CHECK (moyenne BETWEEN 0 AND 20),
    credits_possibles    SMALLINT NOT NULL CHECK (credits_possibles >= 0),
    credits_acquis       SMALLINT NOT NULL DEFAULT 0 CHECK (credits_acquis >= 0),
    valide               BOOLEAN NOT NULL DEFAULT FALSE,
    apres_rattrapage     BOOLEAN NOT NULL DEFAULT FALSE,
    calcule_le           TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (etudiant_id, ue_id, annee_academique_id),
    CHECK (credits_acquis <= credits_possibles)
);

CREATE TABLE dette (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    etudiant_id          BIGINT NOT NULL REFERENCES etudiant(id),
    ue_id                BIGINT NOT NULL REFERENCES ue(id),
    annee_academique_id  BIGINT NOT NULL REFERENCES annee_academique(id),
    niveau               SMALLINT NOT NULL CHECK (niveau BETWEEN 1 AND 5),
    credits              SMALLINT NOT NULL CHECK (credits > 0),
    statut               VARCHAR(10) NOT NULL DEFAULT 'OUVERTE' CHECK (statut IN ('OUVERTE','SOLDEE')),
    soldee_le            TIMESTAMPTZ,
    UNIQUE (etudiant_id, ue_id, annee_academique_id)
);

-- Proposition automatique ; chaque recalcul (ex. après rattrapage) crée une nouvelle ligne
CREATE TABLE proposition (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    deliberation_id   BIGINT NOT NULL REFERENCES deliberation(id),
    etudiant_id       BIGINT NOT NULL REFERENCES etudiant(id),
    numero_calcul     INTEGER NOT NULL DEFAULT 1,
    courante          BOOLEAN NOT NULL DEFAULT TRUE,
    credits_annuels   SMALLINT NOT NULL CHECK (credits_annuels >= 0),
    credits_cumules   SMALLINT NOT NULL CHECK (credits_cumules >= 0),
    credits_dette     SMALLINT NOT NULL DEFAULT 0 CHECK (credits_dette >= 0),
    proposition       VARCHAR(25) NOT NULL
                      CHECK (proposition IN ('ADMIS','ADMIS_APRES_RATTRAPAGE','SOUS_CONDITION',
                                             'A_DELIBERER','AJOURNE','BLOQUE_POUR_DETTE')),
    cas_limite        BOOLEAN NOT NULL DEFAULT FALSE,
    regle_passage_id  BIGINT REFERENCES regle_passage(id),
    calcule_le        TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (deliberation_id, etudiant_id, numero_calcul)
);
CREATE UNIQUE INDEX ux_proposition_courante ON proposition (deliberation_id, etudiant_id) WHERE courante;

-- Décision du jury : toujours liée à un auteur, avec l'ancienne proposition (cahier §15)
CREATE TABLE decision_jury (
    id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    proposition_id        BIGINT NOT NULL REFERENCES proposition(id),
    auteur_id             BIGINT NOT NULL REFERENCES utilisateur(id),
    action                VARCHAR(10) NOT NULL CHECK (action IN ('VALIDER','MODIFIER','REJETER')),
    ancienne_proposition  VARCHAR(25) NOT NULL,
    decision              VARCHAR(25) NOT NULL
                          CHECK (decision IN ('ADMIS','ADMIS_APRES_RATTRAPAGE','SOUS_CONDITION',
                                              'A_DELIBERER','AJOURNE','BLOQUE_POUR_DETTE')),
    motif                 VARCHAR(1000),
    decision_collective   BOOLEAN NOT NULL DEFAULT FALSE,
    decide_le             TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (action = 'VALIDER' OR motif IS NOT NULL)
);
CREATE INDEX ix_decision_proposition ON decision_jury (proposition_id);

-- ---------------------------------------------------------------------
-- 6. RATTRAPAGE  (module retake)
-- ---------------------------------------------------------------------
CREATE TABLE ue_a_rattraper (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    proposition_id  BIGINT NOT NULL REFERENCES proposition(id),
    ue_id           BIGINT NOT NULL REFERENCES ue(id),
    credits         SMALLINT NOT NULL CHECK (credits > 0),
    prioritaire     BOOLEAN NOT NULL DEFAULT FALSE,
    statut          VARCHAR(12) NOT NULL DEFAULT 'A_RATTRAPER'
                    CHECK (statut IN ('A_RATTRAPER','VALIDEE','NON_VALIDEE')),
    UNIQUE (proposition_id, ue_id)
);

-- ---------------------------------------------------------------------
-- 7. RAPPORTS, AUDIT, NOTIFICATIONS  (modules reporting / audit / notification)
-- ---------------------------------------------------------------------
CREATE TABLE proces_verbal (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    deliberation_id  BIGINT NOT NULL REFERENCES deliberation(id),
    genere_par       BIGINT REFERENCES utilisateur(id),
    genere_le        TIMESTAMPTZ NOT NULL DEFAULT now(),
    chemin_fichier   VARCHAR(500) NOT NULL,
    empreinte_sha256 CHAR(64),
    signe_par        BIGINT REFERENCES utilisateur(id),
    signe_le         TIMESTAMPTZ
);

CREATE TABLE audit_log (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    entite           VARCHAR(60) NOT NULL,
    entite_id        BIGINT,
    action           VARCHAR(20) NOT NULL,             -- CREATE, UPDATE, DELETE, DECISION, REOUVERTURE...
    ancienne_valeur  JSONB,
    nouvelle_valeur  JSONB,
    motif            VARCHAR(1000),
    utilisateur_id   BIGINT REFERENCES utilisateur(id),
    adresse_ip       VARCHAR(45),
    cree_le          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_audit_entite ON audit_log (entite, entite_id);
CREATE INDEX ix_audit_date   ON audit_log (cree_le);

CREATE TABLE notification (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    utilisateur_id  BIGINT NOT NULL REFERENCES utilisateur(id) ON DELETE CASCADE,
    type            VARCHAR(30) NOT NULL,
    message         VARCHAR(500) NOT NULL,
    lue             BOOLEAN NOT NULL DEFAULT FALSE,
    cree_le         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 8. GARDE-FOUS EN BASE
-- ---------------------------------------------------------------------
-- Le journal d'audit est en ajout seul : ni UPDATE ni DELETE.
CREATE FUNCTION fn_audit_log_immuable() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'audit_log est en ajout seul (% interdit)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_log_immuable
    BEFORE UPDATE OR DELETE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION fn_audit_log_immuable();

-- Une délibération CLOTUREE n'accepte plus de nouvelle proposition ni décision
-- (réouverture exceptionnelle = repasser la délibération à EN_COURS, tracée dans audit_log).
CREATE FUNCTION fn_delib_cloturee_verrou() RETURNS trigger AS $$
DECLARE
    v_delib_id BIGINT;
    v_statut   VARCHAR(12);
BEGIN
    IF TG_TABLE_NAME = 'proposition' THEN
        v_delib_id := NEW.deliberation_id;
    ELSE  -- decision_jury
        SELECT deliberation_id INTO v_delib_id FROM proposition WHERE id = NEW.proposition_id;
    END IF;
    SELECT statut INTO v_statut FROM deliberation WHERE id = v_delib_id;
    IF v_statut = 'CLOTUREE' THEN
        RAISE EXCEPTION 'Délibération % clôturée : modification interdite', v_delib_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_proposition_verrou
    BEFORE INSERT OR UPDATE ON proposition
    FOR EACH ROW EXECUTE FUNCTION fn_delib_cloturee_verrou();

CREATE TRIGGER trg_decision_verrou
    BEFORE INSERT OR UPDATE ON decision_jury
    FOR EACH ROW EXECUTE FUNCTION fn_delib_cloturee_verrou();
