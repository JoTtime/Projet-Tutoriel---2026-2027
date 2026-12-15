-- =====================================================================
-- V12 : une seule session ouverte par compte
--  - tant qu'un compte a une session ouverte sur un appareil, une connexion
--    depuis un autre appareil est refusée (409 ALREADY_SIGNED_IN), jusqu'à la
--    déconnexion, l'inactivité ou la fin du jeton ;
--  - appareil : identifiant aléatoire que l'application garde sur l'appareil.
--    Le même appareil peut se reconnecter : sa nouvelle session remplace
--    l'ancienne (motif REMPLACEE) ;
--  - les sessions ouvertes avant V12 n'ont pas d'appareil : elles comptent
--    comme un autre appareil jusqu'à leur fin.
-- =====================================================================
ALTER TABLE session_utilisateur ADD COLUMN appareil VARCHAR(64);

ALTER TABLE session_utilisateur DROP CONSTRAINT IF EXISTS session_utilisateur_motif_fin_check;
ALTER TABLE session_utilisateur ADD CONSTRAINT session_utilisateur_motif_fin_check
    CHECK (motif_fin IN ('DECONNEXION', 'INACTIVITE', 'MOT_DE_PASSE', 'REMPLACEE'));

CREATE INDEX idx_session_utilisateur_ouverte ON session_utilisateur (utilisateur_id) WHERE terminee_le IS NULL;
