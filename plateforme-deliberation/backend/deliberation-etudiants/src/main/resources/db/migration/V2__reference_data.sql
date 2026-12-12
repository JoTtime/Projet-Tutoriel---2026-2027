-- =====================================================================
-- V2 : données de référence (pas de données d'étudiants)
-- Rôles du cahier des charges §14, écoles, cycles, règles d'exemple §6.
-- =====================================================================
INSERT INTO role (code, libelle) VALUES
    ('ADMIN',        'Administrateur'),
    ('GESTIONNAIRE', 'Gestionnaire académique'),
    ('JURY',         'Membre du jury'),
    ('PRESIDENT',    'Président du jury'),
    ('AUDITEUR',     'Auditeur');

INSERT INTO ecole (code, libelle) VALUES
    ('SJI', 'Saint Jean Ingénieur'),
    ('SJM', 'Saint Jean School Of Management');

INSERT INTO cycle (ecole_id, code, libelle)
SELECT e.id, c.code, c.libelle
FROM ecole e
JOIN (VALUES ('SJI','LICENCE','Licence'),
             ('SJI','MASTER','Master'),
             ('SJI','INGENIEUR','Ingénieur'),
             ('SJM','LICENCE','Licence'),
             ('SJM','MASTER','Master')) AS c(ecole, code, libelle)
  ON c.ecole = e.code;

-- Règles d'exemple du cycle Ingénieur (SJI). Elles restent modifiables par
-- l'administrateur : toute modification crée une nouvelle version.
INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT r.code, 1, r.libelle, cy.id, r.niveau, TRUE
FROM cycle cy
JOIN ecole e ON e.id = cy.ecole_id AND e.code = 'SJI' AND cy.code = 'INGENIEUR'
CROSS JOIN (VALUES
    ('ING_N1_N2', 'Ingénieur N1 vers N2 : crédits annuels >= 45', 1),
    ('ING_N2_N3', 'Ingénieur N2 vers N3 : crédits cumulés >= 120', 2),
    ('ING_N3_N4', 'Ingénieur N3 vers N4 : crédits annuels >= 45', 3),
    ('ING_N4_N5', 'Ingénieur N4 vers N5 : aucune dette en 3e année', 4)
) AS r(code, libelle, niveau);

INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT rp.id, 1, 1, c.variable, c.operateur, c.valeur, c.niveau_cible
FROM regle_passage rp
JOIN (VALUES
    ('ING_N1_N2', 'CREDITS_ANNUELS', '>=',  45::numeric, NULL::smallint),
    ('ING_N2_N3', 'CREDITS_CUMULES', '>=', 120::numeric, NULL::smallint),
    ('ING_N3_N4', 'CREDITS_ANNUELS', '>=',  45::numeric, NULL::smallint),
    ('ING_N4_N5', 'DETTE_NIVEAU',    '=',    0::numeric, 3::smallint)
) AS c(code, variable, operateur, valeur, niveau_cible)
  ON c.code = rp.code AND rp.version = 1;
