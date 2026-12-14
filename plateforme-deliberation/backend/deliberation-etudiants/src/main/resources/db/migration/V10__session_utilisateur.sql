-- =====================================================================
-- V10 : sessions de connexion (PB-07, design M1 : classe Session)
--  - une ligne par connexion réussie ; son identifiant est porté par le jeton
--    (revendication "sid"), le jeton seul ne suffit donc plus ;
--  - la déconnexion termine la session côté serveur : le jeton est refusé
--    ensuite, même s'il n'a pas encore expiré ;
--  - derniere_activite permet de fermer une session restée inactive trop
--    longtemps (délai configurable, app.security.idle-minutes-web / -mobile) ;
--  - supprimée avec l'utilisateur ; les sessions expirées depuis 30 jours sont
--    effacées à chaque connexion.
-- =====================================================================
CREATE TABLE session_utilisateur (
    id                UUID         PRIMARY KEY,
    utilisateur_id    BIGINT       NOT NULL REFERENCES utilisateur(id) ON DELETE CASCADE,
    client            VARCHAR(10)  NOT NULL CHECK (client IN ('WEB', 'MOBILE')),
    cree_le           TIMESTAMPTZ  NOT NULL DEFAULT now(),
    derniere_activite TIMESTAMPTZ  NOT NULL DEFAULT now(),
    expire_le         TIMESTAMPTZ  NOT NULL,
    terminee_le       TIMESTAMPTZ,
    motif_fin         VARCHAR(20)  CHECK (motif_fin IN ('DECONNEXION', 'INACTIVITE', 'MOT_DE_PASSE')),
    CHECK ((terminee_le IS NULL) = (motif_fin IS NULL)),
    CHECK (expire_le > cree_le)
);

CREATE INDEX idx_session_utilisateur_utilisateur ON session_utilisateur (utilisateur_id);
CREATE INDEX idx_session_utilisateur_expire ON session_utilisateur (expire_le);
