# deliberation-jury-mobile

Application mobile Delibero pour le jury (Android).
Ionic 8 + Capacitor 8 + Angular 21 (composants standalone, signals).

Pour qui (décision D10) : le **membre du jury** et le **président du jury**. Le membre a l'accueil du jury
sans les actions du président (seuil, paramètres, validation finale et clôture). Les autres rôles utilisent le web.

Écrans faits (maquettes « Sign in mobile », « Phone preview », « Profile v8 ») :

- **Sign in** : photos qui défilent, **e-mail** et mot de passe (D6 bis). « Forgot password? » demande un lien
  de réinitialisation par e-mail (mock). Un compte neuf change son mot de passe temporaire à la première connexion.
- **Home** : en-tête photo, cloche, menu « Change session », tuiles, barre du bas flottante.
  Le président voit en plus « Validation parameters » avec l'état du verrou, et « Final validation ».
- **Validation parameters** (président, UC-28, D11) : modifiables seulement avant la séance du jury
  (PRE_DELIBEREE sans décision) ou après (EN_RATTRAPAGE, ROUVERTE). Motif obligatoire ; chaque changement
  archive le jeu précédent (historique des versions). Paramètres de l'école en lecture seule.
- **Profile** (D15, aspect Android) : sous-pages Personal details (avec l'e-mail), Role and rights (accès Mobile),
  My sessions, Security, My activity ; interrupteur Notifications ; choix de la langue ; feuille « Sign out ».
  Pas de signature dessinée (le président signe le PV imprimé à la main), pas de déverrouillage biométrique.
- **Notifications** : liste des notifications dans l'application (pas d'e-mail, pas de push).
- Les tuiles (Summary, Proposals, ...) et les onglets Files et Validation ouvrent un écran « pas encore construit ».

**Langue** : anglais par défaut, français au choix dans Profile, Language. Le service `core\i18n\i18n.service.ts`
lit `en.json` et `fr.json` (même fichier de service que le web) ; le choix est gardé sur le téléphone.
Les codes de décision restent en français (ADMIS, AJOURNE...).

**Session** (D16) : elle dure 12 heures au plus. Elle est gardée en `sessionStorage` : fermer puis rouvrir
l'application redemande le mot de passe.

Les couleurs et polices viennent de `..\shared\delibero-tokens.css`, le même fichier que l'application web.

## Comment l'application est construite (Ionic + Capacitor)

L'application est une application **Angular 21** (composants standalone, signals). **Ionic 8** lui fournit les
composants mobiles et **Capacitor 8** l'emballe dans une vraie application Android. Le même code tourne dans
Chrome (modes a et b ci-dessous) et dans l'application installée (mode c).

```
Angular 21 (pages, services, signals)
   └─ Ionic 8 : ion-app, ion-router-outlet, ion-tabs, ion-content, ion-modal, animations
        └─ ng build → dossier www\ (HTML, JS, CSS)
             └─ Capacitor 8 : npx cap sync android copie www\ dans android\app\src\main\assets\public
                  └─ Android : MainActivity (BridgeActivity) affiche www\ dans une WebView, servie par https://localhost
```

### Ionic : les composants mobiles

- **Branchement** dans `src\app\app.config.ts` :
  `provideIonicAngular({ mode: 'md', animated: true, navAnimation: pageTransition })`.
  - Le mode `md` (Material) est forcé partout, y compris dans Chrome sur le PC, parce que l'application vise Android.
  - `IonicRouteStrategy` garde les pages en mémoire : revenir sur un onglet ne recharge pas la page.
- **Composants standalone** importés un par un depuis `@ionic/angular/standalone`, sans `IonicModule` :
  seuls ceux qui servent entrent dans le bundle.

  | Composant | Où | Rôle |
  |---|---|---|
  | `ion-app`, `ion-router-outlet` | `app.component.ts` | coque de l'application, pile de pages avec transitions |
  | `ion-tabs`, `ion-tab-bar`, `ion-tab-button` | `pages\tabs\tabs.page.ts` | barre du bas : Home, Files, Validation (président) ou Alerts (membre), Profile, et le bouton rond central |
  | `ion-content` | chaque page | zone qui défile, en plein écran (`[fullscreen]="true"`) sous la barre d'état |
  | `ion-modal` | `pages\profile` | feuilles qui montent du bas (Personal details, Role, Sessions) |
  | `createAnimation` | `shared\utils\page-transition.ts`, `shared\utils\overlay-animations.ts` | transitions de page et de feuille |

- **Fait à la main, sans composant Ionic** :
  - la barre du bas en verre liquide (`pages\tabs\tabs.page.*` et `shared\utils\liquid-glass.ts`) ;
  - le menu latéral (`shared\components\side-drawer.component.ts`) ;
  - la feuille de détail d'un dossier (`shared\components\sheet.component.ts`) ;
  - les icônes (sprite SVG dans `src\index.html`, directive `icon`).
- **Styles** : `src\global.scss` charge dans cet ordre :
  - les CSS d'Ionic ;
  - les couleurs communes de `..\shared\delibero-tokens.css`, le même fichier que le web ;
  - les variables du mobile (`--m-bg`, `--m-card`...) ;
  - le thème sombre (`[data-theme='dark']`).
- **Zones sûres** (encoche, barre de gestes) : variables `--safe-top` et `--safe-bottom` de `global.scss`, tirées de
  `env(safe-area-inset-*)`. La place laissée en bas de chaque page pour la barre du bas est `--nav-space`.
- **Routes** (`src\app\app.routes.ts`) :
  - chaque page est chargée à la demande (`loadComponent`) ;
  - les onglets sont les enfants de la route `tabs` ;
  - `authGuard` protège les pages du jury, `chairGuard` celles du président.

### Capacitor : l'application Android

- **Configuration** dans `capacitor.config.ts` :
  - identifiant `cm.saintjean.delibero`, qui ne pourra plus changer après la publication (D16) ;
  - nom `Delibero` ;
  - dossier web `www`, le même que le `outputPath` de `angular.json` ;
  - `allowMixedContent: false` : HTTPS seulement en production.
- **Projet Android** : le dossier `android\` a été créé par `npx cap add android`.
  - `MainActivity` hérite de `BridgeActivity` de Capacitor, sans code en plus.
  - La seule permission est `INTERNET`.
  - Android 7 (API 24) au minimum, cible API 36 (`android\variables.gradle`).
- **Synchronisation** : `npm run cap:sync` lance `ng build` puis `cap sync android`. La commande copie `www\` dans le
  projet Android et inscrit les plugins dans `android\capacitor.settings.gradle`. Ce fichier est régénéré à chaque
  synchronisation : ne pas le modifier à la main.
- **Plugins utilisés** :

  | Plugin | Où | Pour quoi |
  |---|---|---|
  | `@capacitor/app` | `app.component.ts` | événement `resume` : au retour dans l'application, vérifier si la session de 12 h est finie (D16) |
  | `@capacitor/status-bar` | `core\services\status-bar.service.ts` | icônes de la barre d'état claires sur les en-têtes photo, sombres sur les pages claires |

  Chaque appel natif est protégé par `Capacitor.isNativePlatform()` : dans Chrome, il ne fait rien et ne plante pas.
- **Rechargement à chaud** : `npx cap run android -l --host <adresse du PC> --port 8100` installe l'application sur le
  téléphone, mais charge les pages depuis `ng serve` sur le PC (mode c ci-dessous).
- **Production** : `ng build` (configuration `production`), `cap sync`, puis un AAB signé dans Android Studio
  (voir « Mise en production »).

### Ce qui n'est pas natif

Pas de notifications push, pas de biométrie, pas de caméra, pas de stockage natif. La session est gardée en
`sessionStorage` et les préférences (langue, thème) en `localStorage`, dans la WebView.

Pour ajouter un plugin plus tard : `npm install @capacitor/<plugin>`, puis `npm run cap:sync`.

## Prérequis

- Node.js 24 (testé avec 24.11) et npm 11.
- Pour le mode (c) seulement : Android Studio, une fois (il installe le SDK Android et le JDK 21).

Installation, une seule fois, dans PowerShell :

```powershell
cd D:\plateforme-deliberation\frontend\deliberation-jury-mobile
npm install
```

## Comptes de démonstration (services MOCK)

Le backend n'a pas encore de contrôleur REST. `useMockApi: true` dans `src\environments\` :
l'application utilise les services du dossier `src\app\core\mocks`. N'importe quel mot de passe non vide est accepté.

| E-mail | Résultat |
|---|---|
| p.nkoulou@saintjean.cm | Jury Chair : accueil du président (paramètres, validation finale) |
| s.fotso@saintjean.cm | Jury Member : accueil du jury, trois onglets |
| c.mballa@saintjean.cm | Jury Member, jamais connectée : doit choisir un nouveau mot de passe (10 caractères au moins) |
| d.essomba@, r.tchinda@, h.ngono@saintjean.cm | refusés : « use the Delibero web platform » |

La liste des rôles admis est la constante `MOBILE_ROLES` de `src\app\core\models\role.model.ts`.
ole.model.ts`.
Sessions du mock : N1 (PRE_DELIBEREE, 9 décisions, paramètres verrouillés), N3 (PRE_DELIBEREE, 0 décision,
paramètres modifiables), N2 (CLOTUREE), N1 2024/2025 (ARCHIVEE).

## (a) Dans Chrome sur le PC, avec l'émulation d'appareil

```powershell
cd D:\plateforme-deliberation\frontend\deliberation-jury-mobile
npm start
```

`npm start` lance `ng serve --port 8100`. Ouvrir http://localhost:8100 dans Chrome, puis :

1. `F12` pour ouvrir les outils de développement ;
2. `Ctrl+Shift+M` pour la barre d'appareils ;
3. choisir un téléphone (par exemple « Pixel 7 ») ou « Dimensions » 390 × 844 ;
4. `F5` pour recharger.

Arrêter le serveur avec `Ctrl+C`.

Avec le CLI Ionic (non installé dans ce projet) la commande équivalente est `ionic serve --port 8100`.
Il faut d'abord l'installer : `npm install -g @ionic/cli`.

## (b) Sur un vrai téléphone, sur le même Wi-Fi

1. Lancer le serveur sur toutes les interfaces :

   ```powershell
   cd D:\plateforme-deliberation\frontend\deliberation-jury-mobile
   npm run start:lan
   ```

   `npm run start:lan` lance `ng serve --host 0.0.0.0 --port 8100`. Le terminal affiche les adresses « Network ».

2. Trouver l'adresse du PC sur le Wi-Fi : `ipconfig`, ligne « Adresse IPv4 » de la carte Wi-Fi
   (par exemple `192.168.1.20`).
3. Sur le téléphone, ouvrir Chrome à l'adresse `http://192.168.1.20:8100` (remplacer par l'adresse du PC).
4. Si la page ne s'ouvre pas : le réseau Wi-Fi doit être « Privé » dans Windows, et le pare-feu doit
   laisser passer le port 8100. Dans un PowerShell **administrateur** :

   ```powershell
   New-NetFirewallRule -DisplayName "Delibero dev 8100" -Direction Inbound -Protocol TCP -LocalPort 8100 -Action Allow -Profile Private
   ```

Les appels à l'API passent par le serveur de développement du PC (`proxy.conf.json` vers
http://localhost:8080). Le profil de développement du backend autorise les origines IPv4 privées sur le port 8100 ;
la configuration CORS de production n'est pas élargie.

## (c) L'application Android, avec rechargement automatique

Une seule fois :

1. Installer Android Studio, l'ouvrir une fois et laisser l'assistant installer le SDK.
2. Déclarer le SDK (puis fermer et rouvrir le terminal) :

   ```powershell
   setx ANDROID_HOME "$env:LOCALAPPDATA\Android\Sdk"
   ```

3. Sur le téléphone : activer les options pour les développeurs et le débogage USB, puis brancher le câble.
4. Ouvrir le projet Android une fois pour que Gradle se synchronise :

   ```powershell
   cd D:\plateforme-deliberation\frontend\deliberation-jury-mobile
   npm run build
   npx cap sync android
   npx cap open android
   ```

Ensuite, à chaque séance de travail, deux terminaux :

```powershell
# Terminal 1 : le serveur de développement
cd D:\plateforme-deliberation\frontend\deliberation-jury-mobile
npm run start:lan
```

```powershell
# Terminal 2 : l'application sur le téléphone (remplacer l'adresse par celle du PC, voir ipconfig)
cd D:\plateforme-deliberation\frontend\deliberation-jury-mobile
npx cap run android -l --host 192.168.1.20 --port 8100
```

Variante sans Wi-Fi, téléphone en USB :

```powershell
npx cap run android -l --host localhost --port 8100 --forwardPorts 8100:8100
```

Pour voir les téléphones et émulateurs disponibles : `npx cap run android --list`.

Attention : la commande `npx cap run android -l --external` est une commande du **CLI Ionic**.
Avec le CLI Capacitor 8 seul, elle répond `error: unknown option '--external'` (vérifié).
Avec le CLI Ionic installé (`npm install -g @ionic/cli`), `ionic cap run android -l --external`
lance le serveur et l'application en une seule commande.

## APK de démonstration (sans câble ni rechargement)

Le script `scripts\build-demo-apk.ps1` produit `dist-apk\Delibero-demo.apk`, une application installée qui parle au
backend lancé sur ce PC. Il écrit `src\environments\environment.demo.ts` (hors git), construit l'application
(configuration `demo`), la copie dans le projet Android et génère un APK de debug avec Gradle. Les versions de
production ne changent pas : HTTPS seulement.

Prérequis : Android Studio installé une fois (SDK Android et Java 21), et le backend lancé sur le port 8080.
La première génération télécharge Gradle et les bibliothèques Android (quelques minutes), les suivantes prennent
environ une minute.

### Option A (par défaut) : sur le même Wi-Fi que le PC

```powershell
cd plateforme-deliberation\frontend\deliberation-jury-mobile
.\scripts\build-demo-apk.ps1
```

L'adresse Wi-Fi du PC est relue à chaque génération, comme avec Expo : après un changement de réseau, il suffit de
relancer le script (sinon `-ApiHost 192.168.x.x`). Le script vérifie aussi que le backend répond à cette adresse. Cette variante autorise le HTTP simple, dans
l'APK de debug seulement. Une seule fois, dans un PowerShell **administrateur**, ouvrir le port du backend :

```powershell
New-NetFirewallRule -DisplayName "Delibero backend 8080" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow -Profile Private,Public
```

### Option B : par un tunnel HTTPS (le téléphone peut être sur n'importe quel réseau)

```powershell
# Terminal 1 : le tunnel vers le backend (laisser ouvert pendant la démo)
cloudflared tunnel --url http://localhost:8080
```

Le terminal affiche une adresse `https://xxxx.trycloudflare.com`. Elle change à chaque lancement du tunnel :
il faut alors regénérer l'APK.

```powershell
# Terminal 2 : l'APK pointé sur le tunnel
cd plateforme-deliberation\frontend\deliberation-jury-mobile
.\scripts\build-demo-apk.ps1 -ApiUrl https://xxxx.trycloudflare.com
```

Le tunnel rend le backend joignable depuis Internet : ne le laisser ouvert que pendant la démo (`Ctrl+C` pour le fermer).

### Installer l'APK sur le téléphone

- Par câble (débogage USB activé) : `& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r dist-apk\Delibero-demo.apk`
- Ou envoyer le fichier sur le téléphone (WhatsApp, Drive, e-mail), l'ouvrir et autoriser l'installation
  d'applications de cette source.

## Adresse de l'API

| Fichier | Utilisé par | Valeur |
|---|---|---|
| `src\environments\environment.development.ts` | `ng serve` (a, b, c) | `/api/v1`, par le proxy vers http://localhost:8080 |
| `src\environments\environment.ts` | `ng build` (application Android installée) | `https://api.example.invalid/api/v1` : **à remplacer** par l'adresse HTTPS réelle |

Dans l'application installée, la page est servie par `https://localhost` : l'adresse de l'API doit être
complète et en HTTPS. Passer `useMockApi` à `false` quand les endpoints du backend existeront.

## Mise en production : un AAB sur Google Play

La version de production est un **Android App Bundle (AAB)** publié sur Google Play (pas un APK).

```powershell
cd D:\plateforme-deliberation\frontend\deliberation-jury-mobile
npm run build
npx cap sync android
npx cap open android
```

Dans Android Studio : *Build > Generate Signed App Bundle or APK > Android App Bundle*, avec la clé
d'envoi (keystore). Le fichier produit est `android\app\release\app-release.aab` ; il s'envoie dans la
Google Play Console (Play App Signing). Garder la keystore et ses mots de passe hors du dépôt
(`*.jks` et `*.keystore` sont dans `.gitignore`).

Avant la première publication :

- l'identifiant `cm.saintjean.delibero` et le nom « Delibero » (`capacitor.config.ts`, D16) ne pourront plus changer ;
- mettre l'adresse réelle de l'API dans `src\environments\environment.ts` ;
- augmenter `versionCode` et `versionName` dans `android\app\build.gradle` à chaque envoi.

## Tests et build

```powershell
cd D:\plateforme-deliberation\frontend\deliberation-jury-mobile
npm run build
$env:CHROME_BIN = "C:\Program Files\Google\Chrome\Application\chrome.exe"
npx ng test --watch=false --browsers=ChromeHeadless
```

## Services MOCK et endpoints attendus

| Service | Endpoints attendus (à confirmer avec le backend) |
|---|---|
| `MockAuthApi` | `POST /api/v1/auth/login` (e-mail + mot de passe), `POST /api/v1/auth/password-reset-requests`, `POST /api/v1/auth/password` (même contrat que le web) |
| `MockNotificationApi` | `GET /api/v1/notifications`, `POST /api/v1/notifications/{id}/read`, `POST /api/v1/notifications/read-all` |
| `MockJurySessionApi` | `GET /api/v1/jury/sessions` |
| `MockParametersApi` | `GET` et `PUT /api/v1/deliberations/{id}/parameters` (paramètres + motif) |
| `MockProfileApi` | `GET /api/v1/me`, `GET /api/v1/me/activity`, `GET /api/v1/me/devices`, `POST /api/v1/me/password` |

## Organisation de `src\app`

- `core\` : API (contrats), mocks, modèles, services (session, notifications, barre d'état, thème, menu latéral),
  traduction (`i18n`), guards (connexion, président), interceptor JWT.
- `shared\` : icônes (`<svg class="i" icon="bell">`), cloche, logo, menu latéral, feuille du bas, directive de verre
  liquide (`glass`), animations des fenêtres et des pages, utilitaires.
- `pages\` : welcome (accueil et présentation), login, tabs (barre du bas), home, files, parameters, profile,
  notifications, placeholder.
- `android\` : projet Android créé par `npx cap add android`, package `cm.saintjean.delibero`. Les dossiers de build
  sont ignorés par git.
