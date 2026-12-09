# deliberation-etudiants-web

Application web Delibero : Angular 21 (composants standalone, signals, SCSS, routes chargées à la demande).

```powershell
cd D:\plateforme-deliberation\frontend\deliberation-etudiants-web
npm install
npx ng serve        # http://localhost:4200 (proxy /api vers http://localhost:8080)
npx ng build
$env:CHROME_BIN = "C:\Program Files\Google\Chrome\Application\chrome.exe"
npx ng test --watch=false --browsers=ChromeHeadless
```

Après le premier `npm install`, committer le fichier `package-lock.json` (nécessaire à la CI).

## Comptes de démonstration (services MOCK)

Le backend n'a pas encore de contrôleur REST. `USE_MOCK_API` vaut `true` dans
`src/app/core/config/api.config.ts` : l'application utilise les services du dossier `core/mocks`.
On se connecte avec l'**e-mail** et le mot de passe (D6 bis). N'importe quel mot de passe non vide est accepté.
Le web est réservé à l'administrateur, au gestionnaire académique et à l'auditeur (D10) ; les rôles du jury
sont renvoyés vers l'application mobile.

| E-mail | Rôle |
|---|---|
| d.essomba@saintjean.cm | Administrator |
| r.tchinda@saintjean.cm | Academic Officer |
| h.ngono@saintjean.cm | Auditor |
| m.owona@saintjean.cm | Academic Officer + Jury Member, jamais connecté : choisit un nouveau mot de passe (10 caractères au moins) |
| p.nkoulou@, s.fotso@saintjean.cm | refusés sur le web (jury : application mobile) |
| a.bello@saintjean.cm | compte désactivé |

« Forgot password? » envoie une demande de lien de réinitialisation par e-mail (mock, même réponse que l'adresse
existe ou non). Les notifications restent dans l'application.

**Users and roles** (UC-03) : e-mail, plusieurs rôles et plusieurs écoles par personne, colonne Access (Web pour
Administrator, Academic Officer, Auditor ; Mobile pour Jury Member et Jury Chair ; « Web + mobile » si la personne
a les deux). « Import users from Excel » : modèle `src/assets/templates/users-import-template.xlsx` (colonnes
First name, Last name, E-mail, Roles, Schools), puis aperçu des lignes contrôlées par le serveur (mock).
Un compte créé reçoit un mot de passe temporaire par e-mail.

Services MOCK : `MockAuthApi`, `MockDashboardApi`, `MockUserAdminApi`, `MockNotificationApi`.
Les endpoints attendus sont écrits en commentaire dans `core/api/*.api.ts`.

## Thème

Les couleurs et polices viennent de `../shared/delibero-tokens.css` (fichier partagé avec l'application
mobile). Le thème clair, sombre ou système se choisit dans le menu de l'avatar.

## Langue

Anglais par défaut, français au choix dans le menu de l'avatar (Language). Service `core/i18n/i18n.service.ts`,
textes dans `core/i18n/en.json` et `fr.json`, pipe `t` ; le choix est gardé dans le navigateur (localStorage),
sans nouveau build. Les codes de décision restent en français (ADMIS, AJOURNE...) dans les deux langues.

## Organisation de `src/app`
- `core/` : configuration, API (contrats), mocks, guards, interceptor JWT, modèles, services, traduction (`i18n`).
- `shared/` : composants (icône, cloche de notifications), pipes et utilitaires.
- `layout/` : structure de l'application (barre du haut, barre latérale d'icônes).
- `features/` : un dossier par espace métier (tableau de bord, administration, gestion académique,
  délibération, rattrapage, rapports, audit). Routes en anglais : `/administration/users`, `/academic`,
  `/deliberation/borderline-cases`, `/resits`, `/reports`, `/audit`, `/access-denied`.
