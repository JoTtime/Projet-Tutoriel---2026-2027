-- A user belongs to exactly one school: keep the first school (lowest id) of users that have several.
DELETE FROM utilisateur_ecole ue
 WHERE ue.ecole_id <> (SELECT MIN(x.ecole_id) FROM utilisateur_ecole x WHERE x.utilisateur_id = ue.utilisateur_id);
