# Development environment setup (Windows + IntelliJ IDEA)

Read this **before** opening the project for the first time. Every step below fixes an error that a team member
actually hit. Follow the steps in order and you will not have to debug JDK, Gradle, Capacitor or certificate
problems yourself.

## 0. Checklist

**You have not cloned the repository yet:** do every step, in order.

1. Install the tools (section 2), including **both** JDK 25 and JDK 21.
2. Set `JAVA_HOME` (JDK 21) and `ANDROID_HOME` (section 3).
3. HTTPS-scanning antivirus (Avast, AVG...)? Apply section 4.
4. Clone, then `npm ci` in both apps and `npm run cap:sync` in the mobile app (section 5.1), **before** opening IntelliJ.
5. Open the repository root in IntelliJ: project SDK = JDK 25, Gradle JVM = JDK 21 (sections 5.2 to 5.7).
6. Create the `deliberation_db` database and run the backend with your `DB_PASSWORD` (section 5.8).
7. Start the web app (`npm start`, http://localhost:4200) and sign in with a demo account (section 5.9).

**You already had the project running before this guide:** read section 8.

## 1. What the project needs

The repository contains three applications. **Two different JDKs are required.** This is normal; it is the
main source of errors.

| Part | Folder | Language / framework | Build tool | Runtime needed |
|---|---|---|---|---|
| Backend API | `backend/deliberation-etudiants` | Java 25, Spring Boot 3.5 | Maven 3.9 | **JDK 25** + PostgreSQL |
| Web app | `frontend/deliberation-etudiants-web` | Angular 21 | npm | Node.js 24 |
| Jury mobile app | `frontend/deliberation-jury-mobile` | Angular 21 + Ionic 8 + Capacitor 8 | npm, then Gradle for Android | Node.js 24, **JDK 21**, Android SDK 36 |

Why two JDKs:

- The backend `pom.xml` sets `<java.version>25</java.version>`, so it only compiles with JDK 25.
- Capacitor 8 compiles its Android code for Java 21. Its Android build uses **Gradle 8.14.3** and the
  **Android Gradle Plugin (AGP) 8.13.0**. Gradle 8.14.3 cannot run on JDK 25 (it supports JDK 17 to 24), and
  JDK 17 cannot compile Java 21 code. **So the Android build must run on JDK 21.**

Do not use an early-access JDK such as `loom-ea-25`, for any part of the project.

## 2. Install the tools (once per computer)

| Tool | Version | Where to get it | Notes |
|---|---|---|---|
| Git | latest | https://git-scm.com | |
| Node.js | 24 LTS (npm 11) | https://nodejs.org | `node --version` must print `v24.x` |
| JDK 25 | 25.0.x (GA, not EA) | IntelliJ: *File > Project Structure > SDKs > + > Download JDK* > version 25, vendor *Oracle OpenJDK* or *Eclipse Temurin* | Goes to `%USERPROFILE%\.jdks\` |
| JDK 21 | 21.0.x | Same dialog, version 21, vendor *Eclipse Temurin* | Used only by Gradle / Android |
| Maven | 3.9.x | Bundled with IntelliJ, nothing to install | Optional standalone install for the terminal |
| PostgreSQL | 18 (16+ works) | https://www.postgresql.org/download/windows | Create the database `deliberation_db` |
| Android SDK | Platform 36, Build-Tools 36, Platform-Tools | Android Studio (easiest) **or** command-line tools (see below) | Goes to `%LOCALAPPDATA%\Android\Sdk` |

### Android SDK without Android Studio (command-line tools)

1. Download *Command line tools only* for Windows from https://developer.android.com/studio#command-line-tools-only.
2. Unzip it so that this file exists:
   `%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest\bin\sdkmanager.bat`
   (the zip contains a `cmdline-tools` folder: rename it to `latest` and put it inside `Sdk\cmdline-tools\`).
3. In PowerShell, with JDK 21 as `JAVA_HOME` (step 3):

   ```powershell
   $sdk = "$env:LOCALAPPDATA\Android\Sdk"
   & "$sdk\cmdline-tools\latest\bin\sdkmanager.bat" --sdk_root=$sdk --licenses
   & "$sdk\cmdline-tools\latest\bin\sdkmanager.bat" --sdk_root=$sdk "platform-tools" "platforms;android-36" "build-tools;36.0.0"
   ```

## 3. Environment variables (once per computer)

Run in PowerShell (replace the JDK folder names with yours: `dir $env:USERPROFILE\.jdks`), then **close and
reopen IntelliJ and every terminal**:

```powershell
setx JAVA_HOME "$env:USERPROFILE\.jdks\temurin-21.0.13"
setx ANDROID_HOME "$env:LOCALAPPDATA\Android\Sdk"
```

Add `%LOCALAPPDATA%\Android\Sdk\platform-tools` (for `adb`) to your user `Path` (Windows search:
*Edit environment variables for your account* > `Path` > *Edit* > *New*).

`JAVA_HOME` points to **JDK 21** because `gradlew` and `npx cap run android` use it. The backend does not
need `JAVA_HOME`: IntelliJ compiles and runs it with the project SDK (JDK 25, step 5).

Check, in a **new** terminal:

```powershell
& "$env:JAVA_HOME\bin\java" -version   # 21.x
node --version                         # v24.x
adb --version
```

`java -version` alone may print another version (for example 22): an Oracle JDK installer puts
`C:\Program Files\Common Files\Oracle\Java\javapath` in the *system* `Path`. That does not matter: Gradle,
Capacitor and IntelliJ use `JAVA_HOME` or their own JDK setting, never the `java` found in `Path`.

## 4. Antivirus HTTPS scanning (Avast, AVG, Kaspersky, ESET, ...)

**Symptoms**

- `PKIX path building failed ... unable to find valid certification path to requested target` in Maven,
  Gradle or IntelliJ while downloading dependencies.
- `java.io.IOException: Unable to establish loopback connection` when Gradle starts.
- A new account never receives its e-mail (temporary password). The backend log shows
  `E-mail '...' to ... FAILED: ... unable to find valid certification path to requested target`: the antivirus
  also intercepts the backend's connection to the mail server (Avast *Mail Shield*).

**Cause.** The antivirus intercepts HTTPS and re-signs every site with its own root certificate. Windows
trusts that certificate, but Java uses its own trust store and does not.

You can check whether this applies to you: if `echo $env:NODE_EXTRA_CA_CERTS` prints a path containing
*Avast* or *AVG*, it does. If you have no such antivirus, skip this step (applying it anyway is harmless).

**Fix for `PKIX path building failed` (no change to the antivirus needed): make Java use the Windows
certificate store.**

1. Create or edit `%USERPROFILE%\.gradle\gradle.properties` (user-level, **not** the one in the project):

   ```properties
   org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8 -Djavax.net.ssl.trustStoreType=Windows-ROOT
   systemProp.javax.net.ssl.trustStoreType=Windows-ROOT
   # optional: always run the Android build on JDK 21, whatever JAVA_HOME says (use / not \)
   org.gradle.java.home=C:/Users/<you>/.jdks/temurin-21.0.13
   ```

2. Set two user variables for the command-line Gradle and Maven clients, then reopen your terminals:

   ```powershell
   setx GRADLE_OPTS "-Djavax.net.ssl.trustStoreType=Windows-ROOT"
   setx MAVEN_OPTS "-Djavax.net.ssl.trustStoreType=Windows-ROOT"
   ```

3. In IntelliJ, *Settings > Build, Execution, Deployment > Build Tools > Maven > Runner > VM Options*:
   `-Djavax.net.ssl.trustStoreType=Windows-ROOT`, and the same value in
   *Maven > Importing > VM options for importer*.

4. Android `sdkmanager` (step 2) needs it too: `$env:SDKMANAGER_OPTS="-Djavax.net.ssl.trustStoreType=Windows-ROOT"`
   before running it.

5. **The backend itself**, so that account e-mails leave: in its run configuration (section 5.8),
   *Modify options > Add VM options*: `-Djavax.net.ssl.trustStoreType=Windows-ROOT`. The Maven settings of
   step 3 do not apply to the application you run with the green arrow.

**Fix for `Unable to establish loopback connection`, only if you see it.** Java creates small socket files in
`%TEMP%`, and something on the computer (antivirus, restricted shell) blocks them. Move them elsewhere for
every Java program, then restart IntelliJ and your terminals:

```powershell
New-Item -ItemType Directory -Force C:\Users\Public\java-sockets
setx JAVA_TOOL_OPTIONS "-Djdk.net.unixdomain.tmpdir=C:/Users/Public/java-sockets"
```

(Java then prints `Picked up JAVA_TOOL_OPTIONS: ...` at each start; that line is harmless. Putting the
option only in `org.gradle.jvmargs` is **not** enough: the Gradle client needs it as well.)

Never commit these settings to the project: `Windows-ROOT` does not exist on macOS or Linux.

## 5. Configure IntelliJ IDEA (2025.3 or newer)

### 5.1 Clone and install the JavaScript dependencies first

Gradle needs files from `node_modules` and from `npx cap sync`. **Do this before IntelliJ syncs Gradle**,
otherwise the sync fails with `Project with path ':capacitor-android' could not be found` or
`capacitor-cordova-android-plugins ... does not exist`.

```powershell
git clone https://github.com/JoTtime/Projet-Tutoriel---2026-2027.git
Set-Location .\Projet-Tutoriel---2026-2027\plateforme-deliberation\frontend\deliberation-etudiants-web
npm ci
Set-Location ..\deliberation-jury-mobile
npm ci
npm run cap:sync
```

`npm run cap:sync` builds the app into `www\`, copies it into the Android project and generates
`android\capacitor-cordova-android-plugins\` (ignored by Git, so it never comes with the clone).

Always run `npm` commands inside one of the two app folders. Running `npm install` in `frontend\` creates
a useless `frontend\package-lock.json`: delete it.

### 5.2 Open the project

*File > Open* > select the **repository root** folder `Projet-Tutoriel---2026-2027`. When IntelliJ asks,
*Trust Project*.

### 5.3 Project SDK = JDK 25 (backend)

*File > Project Structure* (`Ctrl+Alt+Shift+S`):

- *Project > SDK*: **25** (a GA build, for example `openjdk-25` or `temurin-25`, never `loom-ea-25`).
- *Project > Language level*: **SDK default (25)**.
- *SDKs*: also add JDK 21 here (`+ > Add JDK from disk` or `Download JDK`), so IntelliJ can offer it to Gradle.

### 5.4 Backend (Maven)

1. Right-click `plateforme-deliberation/backend/deliberation-etudiants/pom.xml` > *Add as Maven Project*
   (skip if the Maven tool window already lists `deliberation-etudiants`).
2. *Settings > Build, Execution, Deployment > Build Tools > Maven*:
   - *Maven home path*: *Bundled (Maven 3)*.
   - *Importing > JDK for importer*: *Use Project JDK* (25).
   - *Runner > JRE*: *Use Project JDK* (25).
   - VM options from step 4 if you have an HTTPS-scanning antivirus.
3. Maven tool window > *Reload All Maven Projects*.

### 5.5 Android (Gradle): Gradle JVM = JDK 21

1. If the Gradle tool window does not list the Android project, right-click
   `plateforme-deliberation/frontend/deliberation-jury-mobile/android/build.gradle` > *Link Gradle Project*.
2. *Settings > Build, Execution, Deployment > Build Tools > Gradle*:
   - *Distribution*: **Wrapper** (uses `gradle-wrapper.properties`, Gradle 8.14.3).
   - *Gradle JVM*: **JDK 21** (or `JAVA_HOME` if it points to JDK 21). **Not 25, not 17, not an EA build.**
3. Gradle tool window > *Reload All Gradle Projects*.

**Never accept IntelliJ's or Android Studio's offer to "upgrade Gradle" or "upgrade the Android Gradle
Plugin".** The versions are those of the Capacitor 8 template. Gradle 9 with AGP 8.13 fails with
`Failed to create service 'AndroidProblemReporterProvider'`.

### 5.6 Android SDK in IntelliJ

- *Settings > Plugins*: make sure the **Android** plugin is enabled (bundled with IntelliJ IDEA).
- *Settings > Languages & Frameworks > Android SDK Updater*: *Android SDK Location* =
  `%LOCALAPPDATA%\Android\Sdk`.

If the Android plugin causes trouble, you can open only the `android\` folder in **Android Studio**
(`npx cap open android`) and keep IntelliJ for the backend and the web app. Both IDEs can be open at the same
time; apply step 5.5 in Android Studio as well (*Gradle JDK* = JDK 21 or *JetBrains Runtime 21*).

### 5.7 Node.js / Angular

*Settings > Languages & Frameworks > Node.js*: *Node interpreter* = Node 24, *Package manager* = npm.
Run the apps with the `npm` scripts (`npm start`), from the *npm* tool window or the terminal.

### 5.8 Run the backend

1. Create the database once, in **your Windows PostgreSQL** (pgAdmin, or
   `psql -h localhost -U postgres -c "CREATE DATABASE deliberation_db;"`). Flyway creates the tables, never the
   database itself.
2. Open `DeliberationEtudiantsApplication.java` > green arrow > *Modify Run Configuration*:
   - *Environment variables*: `DB_PASSWORD=<your postgres password>`.
   - With an HTTPS-scanning antivirus (step 4): *Modify options > Add VM options*:
     `-Djavax.net.ssl.trustStoreType=Windows-ROOT`. Without it, sign-in works but **account e-mails are not
     delivered**.
   - Do **not** set `MAIL_ENABLED=false`: the e-mail is the only way a new account gets its temporary password.

   The `dev` profile is active by default. At the first start Flyway applies migrations V1 to V12, then the
   `dev` profile creates the demo accounts (section 5.9).
3. http://localhost:8080/swagger-ui.html shows the API.

**Account e-mails.** Creating an account or *Reset password* e-mails a temporary password to the person (the
administrator never sees it). Mail is on by default and goes through the project's shared Gmail sender. After
creating an account, the backend console shows one of:

- `E-mail '...' sent to j***@...`: delivered to Gmail. If it does not arrive, look in the recipient's spam.
- `E-mail '...' to ... FAILED: ... unable to find valid certification path`: antivirus, add the VM option above.
- `E-mail '...' to ... FAILED: ... 535 ... Username and Password not accepted`: the Gmail app password of the
  sender was revoked; ask the team for the new one and set it as `MAIL_PASSWORD` in the run configuration.
- `E-mail '...' NOT sent ... app.mail.enabled=false`: remove `MAIL_ENABLED=false` from the run configuration.

The account is created in every case. Once the cause is fixed, use *Reset password* on it to send a new e-mail.

**Do not edit `application.properties` for your own computer.** It is shared by everyone:

- Your database password goes in the run configuration (`DB_PASSWORD`), never in the file. Other variables
  exist for the rest: `DB_URL`, `DB_USERNAME`, `JWT_SECRET`, `MAIL_ENABLED`, `CORS_ORIGINS`.
- Keep the port **8080**: both frontends send `/api` to `http://localhost:8080` (`proxy.conf.json`). If
  another program already uses 8080, stop that program instead of moving the backend (troubleshooting table).
- If you changed it anyway, do not commit it: `git restore plateforme-deliberation/backend/deliberation-etudiants/src/main/resources/application.properties`.

### 5.9 Demo accounts (dev profile)

The backend creates these accounts at start-up in the `dev` profile, when an account with the same login or
e-mail does not exist yet. It never modifies an existing account. **Password of every account: `Demo@2026`.**
Sign in with the login or with the e-mail.

| Login | E-mail | Role | School | App | Lands on |
|---|---|---|---|---|---|
| `admin` | `admin@demo.local` | Administrator | SJI + SJM | Web | `/administration` |
| `gestionnaire.sji` | `gestionnaire.sji@saintjeaningenieur.org` | Academic officer | SJI | Web | `/academic` |
| `auditeur.sji` | `auditeur.sji@saintjeaningenieur.org` | Auditor | SJI | Web | `/audit` |
| `president.sji` | `president.sji@saintjeaningenieur.org` | Jury chair | SJI | Mobile | `/tabs/home` |
| `jury.sji` | `jury.sji@saintjeaningenieur.org` | Jury member | SJI | Mobile | `/tabs/home` |
| `gestionnaire.sjm` | `gestionnaire.sjm@saintjeanmanagement.org` | Academic officer | SJM | Web | `/academic` |
| `auditeur.sjm` | `auditeur.sjm@saintjeanmanagement.org` | Auditor | SJM | Web | `/audit` |
| `president.sjm` | `president.sjm@saintjeanmanagement.org` | Jury chair | SJM | Mobile | `/tabs/home` |
| `jury.sjm` | `jury.sjm@saintjeanmanagement.org` | Jury member | SJM | Mobile | `/tabs/home` |

**School e-mail domains.** An `@saintjeaningenieur…` address belongs to SJI, an `@saintjeanmanagement…` address
to SJM (any ending: `.org`, `.cm`...).
- After sign-in, both apps take the school colours from that domain: **red for SJM, blue for SJI**, and the
  sample data shown (deliberations, jury sessions, students) is the one of that school.
- The backend refuses to create, import or edit an account whose school e-mail belongs to the other school
  (error 422 "choose the school SJM, not SJI"). Other addresses (gmail...) are accepted for either school.

**Already ran the backend before this change?** Your 8 demo accounts still have `@demo.local` e-mails (the
start-up never modifies an existing account). Update them once in pgAdmin or psql:

```sql
UPDATE utilisateur SET email = login || '@saintjeaningenieur.org'
 WHERE login IN ('gestionnaire.sji','auditeur.sji','president.sji','jury.sji') AND email = login || '@demo.local';
UPDATE utilisateur SET email = login || '@saintjeanmanagement.org'
 WHERE login IN ('gestionnaire.sjm','auditeur.sjm','president.sjm','jury.sjm') AND email = login || '@demo.local';
```

- A web role signing in on the mobile app (or the reverse) gets **403**: that is intended (each role works
  on one app). It does not count as a failed attempt.
- An account has exactly one role and one school; only `admin` covers both schools.
- Five wrong passwords lock an account for 15 minutes.
- The e-mails `p.nkoulou@saintjean.cm`, `s.fotso@saintjean.cm`... of the mobile README belong to the old mock
  sign-in: they do not exist in the backend.
- Other accounts you create in *Users and roles* exist only in **your** database. To give a teammate the same
  data, send a dump: `pg_dump -h localhost -U postgres -Fc deliberation_db -f delib.dump`, restored with
  `pg_restore -h localhost -U postgres -d deliberation_db --clean delib.dump`.

## 6. Daily commands

| Goal | Folder | Command |
|---|---|---|
| Backend tests | `backend\deliberation-etudiants` | IntelliJ Maven window > *Lifecycle > test* |
| Web app | `frontend\deliberation-etudiants-web` | `npm start`, then http://localhost:4200 |
| Mobile app in Chrome | `frontend\deliberation-jury-mobile` | `npm start`, then http://localhost:8100 |
| Copy the mobile app into Android | `frontend\deliberation-jury-mobile` | `npm run cap:sync` |
| Debug APK | `frontend\deliberation-jury-mobile\android` | `.\gradlew.bat assembleDebug` (output `app\build\outputs\apk\debug\app-debug.apk`) |
| Run on a phone / emulator | `frontend\deliberation-jury-mobile` | `npx cap run android` (see the mobile README for live reload) |

Run `npm run cap:sync` again after every `npm install` of a Capacitor plugin and before building the APK.

### Opening the mobile app from a real phone (same Wi-Fi, or the phone's hotspot)

1. `npm run start:lan` in `frontend\deliberation-jury-mobile` (listens on all interfaces, port 8100).
2. Find the PC address on that network: `ipconfig`, line *IPv4 Address* under **Wi-Fi** (on an Android
   hotspot it is usually `192.168.43.x`). Ignore the VMware, WSL, Tailscale and `169.254.x.x` addresses.
3. On the phone's browser: `http://<that address>:8100`.

If the page does not load on the phone but `http://<that address>:8100` loads on the PC itself, Windows
Firewall blocks it. When Windows first asks about `node.exe` it only allows the network type you were on
(often *Public*), and the other type stays blocked. Check the Wi-Fi network type
(`Get-NetConnectionProfile`, column *NetworkCategory*), then, in a PowerShell **run as administrator**, allow
the dev ports on that type (here *Private*; use `-Profile Public` if your network is Public):

```powershell
New-NetFirewallRule -DisplayName "Delibero dev 4200 8100" -Direction Inbound -Protocol TCP -LocalPort 4200,8100 -Action Allow -Profile Private
```

The phone never calls the backend directly: `ng serve` forwards `/api` to `http://localhost:8080` on the PC
(`proxy.conf.json`), so port 8080 does not need a firewall rule.

## 7. Error messages and their fixes

| Error | Cause | Fix |
|---|---|---|
| `Unable to access jarfile ...\gradle\wrapper\gradle-wrapper.jar` | The wrapper jar was ignored by Git (`*.jar` in `.gitignore`) | Fixed in the repository: pull. The `.gitignore` now keeps `gradle-wrapper.jar` |
| `Failed to create service 'com.android.build.gradle.internal.errors.AndroidProblemReporterProvider...'` | Gradle 9.x with AGP 8.13 | Keep `gradle-8.14.3` in `gradle-wrapper.properties`; never accept "upgrade Gradle" |
| `Unsupported class file major version 69` / `Your build is currently configured to use incompatible Java 25` | Gradle runs on JDK 25 | Gradle JVM = JDK 21 (step 5.5), `JAVA_HOME` = JDK 21 |
| `invalid source release: 21` / `error: release version 21 not supported` | Gradle runs on JDK 17 | Gradle JVM = JDK 21 |
| `release version 25 not supported` (Maven) | Maven runs on JDK 21 or older | Project SDK and Maven JRE = JDK 25 (step 5.4); in a terminal: `$env:JAVA_HOME="$env:USERPROFILE\.jdks\<jdk-25 folder>"` first |
| `SDK location not found. Define a valid SDK location with an ANDROID_HOME environment variable...` | No Android SDK, or `ANDROID_HOME` not set | Install the SDK (step 2), set `ANDROID_HOME` (step 3), restart IntelliJ |
| `Project with path ':capacitor-android' could not be found` / `.../node_modules/@capacitor/android/capacitor does not exist` | `npm ci` not run in `deliberation-jury-mobile` | Step 5.1 |
| `.../capacitor-cordova-android-plugins/cordova.variables.gradle does not exist` | `npx cap sync` never run (folder is generated, not in Git) | `npm run cap:sync` |
| `Could not find the web assets directory: .\www` | `ng build` not run before `cap sync` | Use `npm run cap:sync`, which builds first |
| `PKIX path building failed` | Antivirus HTTPS scanning | Step 4 |
| A new account never receives its temporary-password e-mail (it works on a colleague's computer) | Antivirus intercepts the backend's mail connection (`FAILED: ... unable to find valid certification path` in the backend console) | VM option `-Djavax.net.ssl.trustStoreType=Windows-ROOT` in the backend run configuration (section 5.8), restart, then *Reset password* on the account |
| `Unable to establish loopback connection` / `A new daemon was started but could not be connected to` | Java socket files in `%TEMP%` are blocked | Step 4, `JAVA_TOOL_OPTIONS` |
| `BUG! exception in phase 'semantic analysis' ... Unsupported class file major version 69` | Gradle JVM is JDK 25 (often `loom-ea-25`) | Gradle JVM = JDK 21 (step 5.5) |
| `capacitor.settings.gradle` / `capacitor.build.gradle` shown as modified with no visible change | Line endings (Capacitor writes LF) | `.gitattributes` now keeps `*.gradle` in LF. Never edit these two files: `cap sync` regenerates them |
| Phone cannot open `http://<PC address>:8100` (works on the PC) | Windows Firewall allows `node.exe` only on the other network type | Section 6, *Opening the mobile app from a real phone* |
| Backend stops with `FATAL: database "deliberation_db" does not exist` | The database was never created (Flyway creates tables, not the database) | Section 5.8, step 1 |
| Backend stops with `password authentication failed for user "postgres"` | `DB_PASSWORD` not set: the default in `application.properties` is not your password | Set `DB_PASSWORD` in the run configuration (section 5.8) |
| Backend stops with `Port 8080 was already in use`, or the web app says the server cannot be reached | Another program (often a Docker container from another project) uses 8080 | `Get-NetTCPConnection -LocalPort 8080 -State Listen` to find it; stop it (`docker stop <name>`) |
| Two PostgreSQL servers on 5432 (Windows service + Docker) | Each tool may reach a different one | Stop the Docker one, or give it another port |
| Only `admin` exists, or a colleague has users you do not have | Demo accounts are created at start-up (section 5.9); any other account lives only in the database where it was created | Restart the backend with the latest code; for a colleague's own accounts, restore their `pg_dump` (section 5.9) |
| `403` when signing in | The role belongs to the other app (web vs mobile) | Use the right app (section 5.9 table) |
| IntelliJ shows Java errors everywhere in `android\` | Gradle project not synced | Fix the Gradle sync first (steps 5.1 and 5.5), then *Reload All Gradle Projects* |
| `Execution failed for task ':app:checkDebugAarMetadata'` / `compileSdk 36 required` | Android platform 36 missing | `sdkmanager "platforms;android-36"` |

## 8. You already had the project running: what changes when you pull

### Update of 14 December 2026: academic years, one device per account

The backend has three new Flyway migrations: V10 (sign-in sessions), V11 (academic years) and V12 (one device per
account). They run by themselves when the backend restarts: nothing to do in pgAdmin, and your data and accounts
stay as they are.

| What changed | What you do |
|---|---|
| Migrations V10 to V12 | Restart the backend |
| One device per account: an account signed in on one browser or phone is refused on any other one until it signs out there, or after 30 minutes without activity | Use one account per device when you test ([TESTING.md](TESTING.md)) |
| Academic years and the year selector (web) | Nothing |
| New icon and launch screen of the Android app | Rebuild the APK: `.\scripts\build-demo-apk.ps1` in `frontend\deliberation-jury-mobile` (it runs `cap:sync` itself) |

To test everything after pulling, follow [TESTING.md](TESTING.md).

### Earlier update: Gradle wrapper, demo accounts, account e-mails

Nothing in that update touched the database schema (no new or modified Flyway migration), so your database and
your accounts stayed as they were.

| What changed | What you do |
|---|---|
| Android: Gradle wrapper back to **8.14.3** (the Capacitor 8 version), and `gradle-wrapper.jar` added | IntelliJ / Android Studio: *Reload All Gradle Projects*. Gradle JVM must be JDK 21 (section 5.5); Android Studio's default *JetBrains Runtime 21* is fine. If you had accepted an "upgrade Gradle / AGP" locally, discard it: `git restore` the Android files |
| `.gitattributes`: Gradle files in LF | Nothing. If `capacitor.build.gradle` or `capacitor.settings.gradle` still show as modified with no real change: `git restore` them |
| Demo accounts for every role (section 5.9) | Restart the backend: the missing demo accounts are added; your own accounts are not touched |
| Backend unit tests fixed | Nothing |
| Demo accounts use school e-mails; an SJM e-mail cannot be given to an SJI account (and the reverse) | Run the 2-line SQL of section 5.9 if your demo accounts still end in `@demo.local` |
| Account e-mails with an antivirus | If you set `MAIL_ENABLED=false` (an earlier version of this guide said so), remove it. With Avast/AVG, add the VM option of section 5.8 |

Before pulling, commit or stash your own work (`git stash`), and **do not commit your personal
`application.properties` edits** (password, port): use the run configuration variables of section 5.8.

```powershell
git stash
git pull
git stash pop
```

Then, in `frontend\deliberation-jury-mobile`: `npm ci` and `npm run cap:sync`.
