# Modèle de données (V1 à V4) et règles de calcul

Sources : cahier des charges v1.0 et règlement académique SJI, cycle ingénieur, années 3 à 5 (approuvé le 16/12/2025).

## Tables par module (36)
| Module | Tables |
|---|---|
| identity | role, utilisateur, utilisateur_role |
| academic | annee_academique, semestre, ecole, cycle, filiere, specialite, classe, etudiant, inscription_annuelle, ue, ec, enseignement, inscrit, parametre_academique, bareme_mgp |
| évaluations / importer | type_evaluation, evaluation, note, import_lot, import_anomalie |
| rules | regle_passage, condition_regle |
| calculation | resultat_ec, resultat_ue, resultat_semestre, dette |
| deliberation / jury / retake | deliberation, proposition, decision_jury, ue_a_rattraper |
| reporting / audit / notification | proces_verbal, audit_log, notification |

## Calcul d'une UE (règlement III.3 à III.5)
1. Note d'EC = somme (pourcentage x note) / 100 sur les évaluations de l'enseignement ; une absence compte 0 (`note.absent`).
2. Si une note RAT existe pour l'enseignement, elle REMPLACE la note SN ; les autres notes restent (retenue = RAT, jamais la meilleure).
3. Note d'UE = moyenne des EC pondérée par `ec.coefficient`. Arrondi à 2 décimales (demi supérieur) avant toute comparaison.
4. EC éliminatoire : note < 7 (`SEUIL_ELIMINATOIRE`).
5. CA : UE >= 10 et aucun EC éliminatoire. CPC : UE >= 7, aucun EC éliminatoire et MGP du semestre >= 2,00. Sinon NC (0 crédit).
6. UE de stage (`ue.seuil_validation` = 12) : CA si note >= 12, pas de compensation.
7. MGP d'UE : barème `bareme_mgp`. MGP du semestre = moyenne, pondérée par les crédits, du MGP de TOUTES les UE du semestre (validées ou non). MGP annuel = moyenne des deux semestres.
8. Crédits d'UE = somme des `enseignement.credit` de ses EC (30 crédits par semestre, 60 par année).
9. Crédits acquis (CA ou CPC) définitifs ; une UE n'est créditée qu'une fois (`resultat_ue` unique par étudiant, UE, année).
10. Rattrapage : seulement les EC < 10 d'une UE NC, sauf absence à l'examen final ; stage exclu.
11. Reprise : un redoublant ou un étudiant « autorisé » ne repasse que les EC < 10 des UE non capitalisées.

## Variables des règles de passage
- CREDITS_ANNUELS : crédits capitalisés sur les UE du niveau délibéré (y compris ceux acquis lors d'une tentative précédente).
- CREDITS_CUMULES : tous les crédits capitalisés par l'étudiant.
- DETTE_NIVEAU(n) : crédits des UE du niveau n non capitalisés. DETTE_TOTALE : somme sur tous les niveaux suivis.
- NIVEAU_ANGLAIS : A1=1 ... C2=6 (`inscription_annuelle.niveau_anglais`).

## Priorité de la proposition automatique
1. Crédits insuffisants, même avec la marge, ou crédits manquants au niveau en cours pour DETTE_TOTALE -> AJOURNE.
2. Dette d'un niveau antérieur non soldée -> BLOQUE_POUR_DETTE.
3. Autre condition non remplie (anglais) -> AJOURNE.
4. Crédits dans [seuil - marge ; seuil[ (marge = `deliberation.marge_credits`) -> A_DELIBERER.
5. Tout est satisfait -> ADMIS ; ADMIS_APRES_RATTRAPAGE si la proposition calculée sans les notes RAT était différente.
SOUS_CONDITION et AUTORISE sont des décisions du comité (annexe I), pas des propositions.

## Règles actives (V2 + V4)
| Cycle | Transition | Condition | Source |
|---|---|---|---|
| Ingénieur | N1 vers N2 | crédits annuels >= 45 | cahier §6 |
| Ingénieur | N2 vers N3 | cumul >= 120 et anglais >= B1 | cahier §6, règlement IV.3 |
| Ingénieur | N3 vers N4 | crédits annuels >= 45 et anglais >= B2 | règlement III.6 |
| Ingénieur | N4 vers N5 | aucune dette en N3 et crédits annuels >= 45 | règlement III.6 |
| Ingénieur | N5 diplôme | aucune dette et anglais >= B2 | règlement III.6 |
| Licence / Master SJI et SJM | tous | HYPOTHÈSE : annuels >= 45 ; diplômes sans dette | à valider |

## Hypothèses à confirmer
1. SJI propose aussi Licence (N1-N3) et Master (N4-N5) en « Informatique appliquée » ; SJM : Licence/Master en MTQ, BFA, MCV (noms et nombre inventés, MTQ seul confirmé).
2. Règles Licence/Master identiques à l'ingénieur pour les crédits annuels (45/60).
3. Les pénalités d'absence et de retard (III.8) sont déjà intégrées aux notes importées : non recalculées.
4. N5 : S9 par spécialité (GC sans spécialité), S10 = stage de 4e année (10 crédits) + stage de fin d'études (20 crédits).
5. « GL » cité à l'oral = Ingénierie Logicielle (IL) du règlement.
6. Hibernate Envers (dans le pom) n'a pas de tables : à ajouter en V5 si `@Audited` est utilisé ; `audit_log` couvre l'audit applicatif.
7. Aucun utilisateur réel : seuls des comptes de démonstration existent dans `database/seed`.
