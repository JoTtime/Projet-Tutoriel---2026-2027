# Modèle de données (V1, V2)

## Tables par module
| Module | Tables |
|---|---|
| identity | role, utilisateur, utilisateur_role |
| academic | annee_academique, semestre, ecole, cycle, filiere, specialite, classe, etudiant, ue, ec, enseignement, inscrit, type_evaluation, evaluation |
| importer | import_lot, import_anomalie, note |
| rules | regle_passage, condition_regle |
| deliberation / calculation | deliberation, resultat_ue, dette, proposition |
| jury / retake | decision_jury, ue_a_rattraper |
| reporting / audit / notification | proces_verbal, audit_log, notification |

## Règles portées par la base
- `note` : anciennes notes conservées (`est_courante`), une seule note courante par inscrit et évaluation, valeur 0-20, `RAT` = session `RATTRAPAGE`.
- `resultat_ue` : unique par (étudiant, UE, année) -> une UE ne crédite qu'une fois (T10).
- `regle_passage` : versionnée (`code` + `version`) ; une seule règle active par portée (cycle, niveau, filière, année).
- `condition_regle` : même `groupe` = ET, groupes différents = OU.
- `proposition` : chaque recalcul crée une ligne (`numero_calcul`), une seule `courante`.
- `decision_jury` : auteur obligatoire, ancienne proposition conservée, motif obligatoire sauf `VALIDER`.
- `audit_log` : ajout seul (trigger refuse UPDATE/DELETE).
- Délibération `CLOTUREE` : trigger refuse toute nouvelle proposition ou décision.

## Hypothèses à confirmer (non précisées dans le cahier des charges)
1. Note de validation d'une UE : 10/20 (calcul applicatif, pas stocké).
2. Moyenne d'UE : pondération par `type_evaluation.pourcentage` (ex. CC 40 %, SN 60 %) ; règle de la note retenue après RAT à définir par l'établissement.
3. Crédits d'une UE = somme des crédits de ses enseignements.
4. Niveaux 1 à 5 pour tous les cycles ; le cycle Ingénieur (SJI) porte les 4 règles d'exemple. Règles Licence/Master à saisir par l'administrateur.
5. `ecole`, `cycle`, `classe.niveau` sont ajoutés au modèle fourni (nécessaires aux règles par école/cycle).
6. Hibernate Envers (dans le pom) n'a pas de tables ici : à ajouter dans une migration V3 si `@Audited` est utilisé. `audit_log` couvre l'audit applicatif.
7. Pas d'utilisateur par défaut : le premier administrateur sera créé par le backend (hash BCrypt).
