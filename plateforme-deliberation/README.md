# Plateforme de deliberation

> **New team member? Read [SETUP.md](SETUP.md) first.** It explains, step by step, how to install the tools
> (two JDKs: 25 for the backend, 21 for Android) and how to configure IntelliJ IDEA without hitting the JDK,
> Gradle, Capacitor and certificate errors. To test the whole app (web and mobile), follow [TESTING.md](TESTING.md).

This folder contains the Spring Boot backend (`backend/deliberation-etudiants`), the web and jury-mobile frontends, shared design tokens, and database model documentation.

## Run the web frontend

Requirements: Git and Node.js `^20.19.0`, `^22.12.0`, or `>=24.0.0` (npm is included with Node.js).

In PowerShell, from the directory where you want the repository cloned:

```powershell
git clone https://github.com/JoTtime/Projet-Tutoriel---2026-2027.git
Set-Location .\Projet-Tutoriel---2026-2027\plateforme-deliberation\frontend\deliberation-etudiants-web
node --version
npm ci
npm start
```

Open http://localhost:4200. Sign-in and profile call the real backend through the dev proxy (`/api` to http://localhost:8080), so start the backend first (SETUP.md, section 5.8) and sign in with a demo account such as `admin` / `Demo@2026` (SETUP.md, section 5.9). `npm ci` installs the locked dependencies from `package-lock.json`.

## Run the jury-mobile frontend in a browser

From the web app directory above:

```powershell
Set-Location ..\deliberation-jury-mobile
npm ci
npm start
```

Open http://localhost:8100. Running the Android app additionally requires Android Studio and its Android SDK.

## Collaboration

Use GitHub Issues to report setup problems and track project tasks. Issues do not install dependencies or configure a member's computer; follow the commands above. A Dev Container could automate more of the local setup if the team decides to add one.
