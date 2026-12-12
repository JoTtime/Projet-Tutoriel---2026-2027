-- =====================================================================
-- V4 : règles de passage d'après le règlement académique SJI (cycle ingénieur)
--      et hypothèses pour Licence / Master (à valider par l'établissement).
-- Une règle modifiée = nouvelle version ; l'ancienne reste en base (inactive).
-- NIVEAU_ANGLAIS : A1=1, A2=2, B1=3, B2=4, C1=5, C2=6.
-- =====================================================================

UPDATE regle_passage SET active = FALSE WHERE version = 1 AND code IN ('ING_N2_N3','ING_N3_N4','ING_N4_N5');

INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT 'ING_N2_N3', 2, 'Ingénieur N2 vers N3 : crédits cumulés >= 120 et anglais >= B1 (IV.3)', cy.id, 2, TRUE
FROM cycle cy JOIN ecole e ON e.id = cy.ecole_id WHERE e.code = 'SJI' AND cy.code = 'INGENIEUR';
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 1, 'CREDITS_CUMULES', '>=', 120, NULL FROM regle_passage WHERE code = 'ING_N2_N3' AND version = 2;
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 2, 'NIVEAU_ANGLAIS', '>=', 3, NULL FROM regle_passage WHERE code = 'ING_N2_N3' AND version = 2;

INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT 'ING_N3_N4', 2, 'Ingénieur N3 vers N4 : >= 75 % des crédits (45/60) et anglais >= B2 (III.6)', cy.id, 3, TRUE
FROM cycle cy JOIN ecole e ON e.id = cy.ecole_id WHERE e.code = 'SJI' AND cy.code = 'INGENIEUR';
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 1, 'CREDITS_ANNUELS', '>=', 45, NULL FROM regle_passage WHERE code = 'ING_N3_N4' AND version = 2;
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 2, 'NIVEAU_ANGLAIS', '>=', 4, NULL FROM regle_passage WHERE code = 'ING_N3_N4' AND version = 2;

INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT 'ING_N4_N5', 2, 'Ingénieur N4 vers N5 : 100 % des crédits de N3 et >= 75 % de N4 (III.6)', cy.id, 4, TRUE
FROM cycle cy JOIN ecole e ON e.id = cy.ecole_id WHERE e.code = 'SJI' AND cy.code = 'INGENIEUR';
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 1, 'DETTE_NIVEAU', '=', 0, 3 FROM regle_passage WHERE code = 'ING_N4_N5' AND version = 2;
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 2, 'CREDITS_ANNUELS', '>=', 45, NULL FROM regle_passage WHERE code = 'ING_N4_N5' AND version = 2;

INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT 'ING_N5_DIPLOME', 1, 'Ingénieur N5 : diplôme = 100 % des crédits et anglais >= B2 (III.6)', cy.id, 5, TRUE
FROM cycle cy JOIN ecole e ON e.id = cy.ecole_id WHERE e.code = 'SJI' AND cy.code = 'INGENIEUR';
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 1, 'DETTE_TOTALE', '=', 0, NULL FROM regle_passage WHERE code = 'ING_N5_DIPLOME' AND version = 1;
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 2, 'NIVEAU_ANGLAIS', '>=', 4, NULL FROM regle_passage WHERE code = 'ING_N5_DIPLOME' AND version = 1;

INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT 'SJI_LIC_N1_N2', 1, 'SJI Licence N1 vers N2 : crédits annuels >= 45 (hypothèse)', cy.id, 1, TRUE
FROM cycle cy JOIN ecole e ON e.id = cy.ecole_id WHERE e.code = 'SJI' AND cy.code = 'LICENCE';
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 1, 'CREDITS_ANNUELS', '>=', 45, NULL FROM regle_passage WHERE code = 'SJI_LIC_N1_N2' AND version = 1;

INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT 'SJI_LIC_N2_N3', 1, 'SJI Licence N2 vers N3 : crédits annuels >= 45 (hypothèse)', cy.id, 2, TRUE
FROM cycle cy JOIN ecole e ON e.id = cy.ecole_id WHERE e.code = 'SJI' AND cy.code = 'LICENCE';
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 1, 'CREDITS_ANNUELS', '>=', 45, NULL FROM regle_passage WHERE code = 'SJI_LIC_N2_N3' AND version = 1;

INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT 'SJI_LIC_N3_DIPLOME', 1, 'SJI Licence : diplôme = aucune dette (hypothèse)', cy.id, 3, TRUE
FROM cycle cy JOIN ecole e ON e.id = cy.ecole_id WHERE e.code = 'SJI' AND cy.code = 'LICENCE';
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 1, 'DETTE_TOTALE', '=', 0, NULL FROM regle_passage WHERE code = 'SJI_LIC_N3_DIPLOME' AND version = 1;

INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT 'SJI_MAS_N4_N5', 1, 'SJI Master N4 vers N5 : crédits annuels >= 45 (hypothèse)', cy.id, 4, TRUE
FROM cycle cy JOIN ecole e ON e.id = cy.ecole_id WHERE e.code = 'SJI' AND cy.code = 'MASTER';
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 1, 'CREDITS_ANNUELS', '>=', 45, NULL FROM regle_passage WHERE code = 'SJI_MAS_N4_N5' AND version = 1;

INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT 'SJI_MAS_N5_DIPLOME', 1, 'SJI Master : diplôme = aucune dette (hypothèse)', cy.id, 5, TRUE
FROM cycle cy JOIN ecole e ON e.id = cy.ecole_id WHERE e.code = 'SJI' AND cy.code = 'MASTER';
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 1, 'DETTE_TOTALE', '=', 0, NULL FROM regle_passage WHERE code = 'SJI_MAS_N5_DIPLOME' AND version = 1;

INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT 'SJM_LIC_N1_N2', 1, 'SJM Licence N1 vers N2 : crédits annuels >= 45 (hypothèse)', cy.id, 1, TRUE
FROM cycle cy JOIN ecole e ON e.id = cy.ecole_id WHERE e.code = 'SJM' AND cy.code = 'LICENCE';
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 1, 'CREDITS_ANNUELS', '>=', 45, NULL FROM regle_passage WHERE code = 'SJM_LIC_N1_N2' AND version = 1;

INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT 'SJM_LIC_N2_N3', 1, 'SJM Licence N2 vers N3 : crédits annuels >= 45 (hypothèse)', cy.id, 2, TRUE
FROM cycle cy JOIN ecole e ON e.id = cy.ecole_id WHERE e.code = 'SJM' AND cy.code = 'LICENCE';
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 1, 'CREDITS_ANNUELS', '>=', 45, NULL FROM regle_passage WHERE code = 'SJM_LIC_N2_N3' AND version = 1;

INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT 'SJM_LIC_N3_DIPLOME', 1, 'SJM Licence : diplôme = aucune dette (hypothèse)', cy.id, 3, TRUE
FROM cycle cy JOIN ecole e ON e.id = cy.ecole_id WHERE e.code = 'SJM' AND cy.code = 'LICENCE';
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 1, 'DETTE_TOTALE', '=', 0, NULL FROM regle_passage WHERE code = 'SJM_LIC_N3_DIPLOME' AND version = 1;

INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT 'SJM_MAS_N4_N5', 1, 'SJM Master N4 vers N5 : crédits annuels >= 45 (hypothèse)', cy.id, 4, TRUE
FROM cycle cy JOIN ecole e ON e.id = cy.ecole_id WHERE e.code = 'SJM' AND cy.code = 'MASTER';
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 1, 'CREDITS_ANNUELS', '>=', 45, NULL FROM regle_passage WHERE code = 'SJM_MAS_N4_N5' AND version = 1;

INSERT INTO regle_passage (code, version, libelle, cycle_id, niveau_depart, active)
SELECT 'SJM_MAS_N5_DIPLOME', 1, 'SJM Master : diplôme = aucune dette (hypothèse)', cy.id, 5, TRUE
FROM cycle cy JOIN ecole e ON e.id = cy.ecole_id WHERE e.code = 'SJM' AND cy.code = 'MASTER';
INSERT INTO condition_regle (regle_id, groupe, ordre, variable, operateur, valeur, niveau_cible)
SELECT id, 1, 1, 'DETTE_TOTALE', '=', 0, NULL FROM regle_passage WHERE code = 'SJM_MAS_N5_DIPLOME' AND version = 1;

