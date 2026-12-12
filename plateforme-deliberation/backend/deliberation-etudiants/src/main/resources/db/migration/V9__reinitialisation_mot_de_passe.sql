-- =====================================================================
-- V9 : "Mot de passe oublié" (A1)
--  - jeton_reinitialisation : un jeton à usage unique, valable peu de temps,
--    envoyé par e-mail. Seule son empreinte SHA-256 est conservée : une fuite
--    de la base ne permet donc pas de réinitialiser un mot de passe.
--  - supprimé avec l'utilisateur ; les jetons d'un utilisateur sont supprimés
--    dès que l'un d'eux est utilisé ou qu'un nouveau est demandé.
-- =====================================================================
CREATE TABLE jeton_reinitialisation (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    utilisateur_id BIGINT       NOT NULL REFERENCES utilisateur(id) ON DELETE CASCADE,
    jeton_hash     VARCHAR(64)  NOT NULL UNIQUE,
    cree_le        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    expire_le      TIMESTAMPTZ  NOT NULL
);

CREATE INDEX idx_jeton_reinitialisation_utilisateur ON jeton_reinitialisation (utilisateur_id);
CREATE INDEX idx_jeton_reinitialisation_expire ON jeton_reinitialisation (expire_le);
