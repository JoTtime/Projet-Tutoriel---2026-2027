-- =====================================================================
-- V6 : rattachement des utilisateurs aux écoles (SJI, SJM)
-- Un utilisateur peut appartenir à une ou plusieurs écoles.
-- Les comptes déjà existants sont rattachés à toutes les écoles (comportement inchangé) :
-- l'administrateur peut ensuite les ajuster depuis l'écran « Utilisateurs et rôles ».
-- =====================================================================
CREATE TABLE utilisateur_ecole (
    utilisateur_id BIGINT NOT NULL REFERENCES utilisateur(id) ON DELETE CASCADE,
    ecole_id       BIGINT NOT NULL REFERENCES ecole(id),
    PRIMARY KEY (utilisateur_id, ecole_id)
);

CREATE INDEX ix_utilisateur_ecole_ecole ON utilisateur_ecole (ecole_id);

INSERT INTO utilisateur_ecole (utilisateur_id, ecole_id)
SELECT u.id, e.id FROM utilisateur u CROSS JOIN ecole e;
