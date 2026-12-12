-- =====================================================================
-- V5 : sécurité des comptes utilisateurs
--  - compteur de tentatives échouées et verrouillage temporaire
--  - date de dernière connexion
--  - changement de mot de passe obligatoire (compte créé ou réinitialisé par l'admin)
-- Les comptes existants gardent un comportement inchangé (valeurs par défaut).
-- =====================================================================
ALTER TABLE utilisateur
    ADD COLUMN tentatives_echouees INTEGER     NOT NULL DEFAULT 0,
    ADD COLUMN verrouille_jusqua   TIMESTAMPTZ,
    ADD COLUMN derniere_connexion  TIMESTAMPTZ,
    ADD COLUMN doit_changer_mdp    BOOLEAN     NOT NULL DEFAULT FALSE;
