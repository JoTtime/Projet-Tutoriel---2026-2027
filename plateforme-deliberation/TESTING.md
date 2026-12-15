# Testing the whole app (web and mobile)

Every team member tests the whole app on their own computer, with their own backend and database, and reports
what fails as a GitHub Issue. This page says what to start, which account to use, what to check on each screen,
and what is expected (not a bug).

## 1. Get ready

1. Pull `main`. Section 8 of [SETUP.md](SETUP.md) says what changed and what to redo.
2. Start, in this order:
   - the backend (IntelliJ, SETUP.md section 5.8), and wait for `Started DeliberationEtudiantsApplication`;
   - the web app: `npm start` in `frontend\deliberation-etudiants-web`, then http://localhost:4200;
   - the mobile app: `npm start` in `frontend\deliberation-jury-mobile`, then http://localhost:8100. In Chrome,
     press F12 then Ctrl+Shift+M to get a phone-sized screen.
3. Sign in with the demo accounts of SETUP.md section 5.9 (one password for all of them).

## 2. Expected behaviour (not bugs)

- **One device per account.** An account signed in on one browser or phone is refused on any other one, until it
  signs out there, or after 30 minutes without activity. Use a different account on each device, for example
  `admin` in Chrome and `president.sji` on your phone. A private (incognito) window counts as another device: it
  is the easiest way to test this rule.
- **One app per role.** The Administrator, Academic officer and Auditor use the web app; the Jury chair and the
  Jury members use the mobile app. The other app refuses them.
- **Five wrong passwords** lock an account for 15 minutes. Try it with an account you do not need right after,
  such as `auditeur.sjm`.
- **Sample data.** Screens marked *sample* in the tables below show fixed data, the same for everybody, and never
  save anything. Check that they display and react correctly, not that they save.
- **To be developed.** A page that only says "Screen to be developed" is expected: skip it.
- **Figures of an academic year** (enrolments, classes, courses, marks) are counted in **your** database: they
  are 0 on a fresh one. To get the same data as a teammate, ask them for a dump (end of SETUP.md section 5.9).
  Never commit a dump: it holds student records.

## 3. Web app (http://localhost:4200)

### 3.1 Sign-in, with any web account

- [ ] Sign in with the login, sign out, then sign in with the e-mail.
- [ ] A wrong password shows a clear message; the fifth one locks the account for 15 minutes.
- [ ] *Forgot password*: the e-mail arrives (look in spam too), its link sets a new password, which works.
- [ ] One device per account: `admin` in Chrome, then `admin` in a private window is refused and says why.
      Sign out in Chrome: the private window can now sign in.
- [ ] A jury account (`president.sji`) is refused on the web app.
- [ ] After *Sign out*, the browser's Back button does not show the app again.

### 3.2 Administrator (`admin`)

| Screen | Data | What to check |
|---|---|---|
| Dashboard | server | the figures of the year chosen in the year selector |
| Users and roles | server | create an account with an e-mail you can read: it receives a temporary password and must choose a new one at its first sign-in. Edit the account, reset its password, delete it. Import accounts from the downloaded template. An SJM e-mail is refused for an SJI account |
| Academic years | server | create a year; open a year: its figures, its two semesters, its status, its history. The year selector at the top changes the year everywhere |
| Programmes, Passing rules, Teaching units | | to be developed |
| Settings | server | change your name (the header follows) and your password. Theme (light, dark) and language stay after a reload |

### 3.3 Academic officer (`gestionnaire.sji`, `gestionnaire.sjm`)

| Screen | Data | What to check |
|---|---|---|
| Dashboard | sample | figures, school colour (blue for SJI, red for SJM) |
| Deliberations, Lists and PV | sample | lists, filters, buttons |
| Students, Enrolments, Grade import, Automatic proposals, Borderline cases, Resit marks, Deliberation reports (PV), Statistics | | to be developed |
| Settings | server | as for the Administrator |

### 3.4 Auditor (`auditeur.sji`, `auditeur.sjm`)

| Screen | Data | What to check |
|---|---|---|
| Dashboard, Audit log, Lists and PV | sample | filters, detail of an entry, buttons |
| Settings | server | as for the Administrator |

### 3.5 Every web role

- [ ] The menu shows only the areas of the role. Typing the address of another area (`/administration` as
      Auditor) shows *Access denied*.
- [ ] Confirmation messages come down from the top of the screen.
- [ ] A narrow window (or the phone size of F12) stays usable.
- [ ] Optional: 30 minutes without touching the app signs you out.

## 4. Mobile app

Test it in one of three ways:

- Chrome at http://localhost:8100, phone-sized (section 1);
- your phone's browser, on the same Wi-Fi as the PC (SETUP.md section 6);
- the APK: `.\scripts\build-demo-apk.ps1` in `frontend\deliberation-jury-mobile` builds
  `dist-apk\Delibero-demo.apk`. Copy it to the phone and install it (allow apps from unknown sources). The phone
  must be on the same Wi-Fi as the PC. If the app cannot reach the server, run once the firewall command the script
  prints (PowerShell as administrator).

Accounts: `president.sji`, `president.sjm` (Jury chair); `jury.sji`, `jury.sjm` (Jury member).

| Screen | Data | What to check |
|---|---|---|
| Sign-in | server | wrong password message; a web account (`admin`) is refused; one device per account (phone, then Chrome) |
| Home | sample, except your name | your first and last name, and the new name after you change it in *Profile*; the session card; the files to decide |
| Files tab | sample | the badge of the tab equals *To decide* on the page; filters and their counts; search by name or student number; a file opens in a sheet that closes when swiped down |
| Menu (top left) | sample | switching session changes the figures (a closed session has nothing to decide); the EN/FR switch slides; dark mode changes without blinking; *Sign out* |
| Validation parameters (Jury chair) | sample | locked once decisions are recorded, open on a session without decisions |
| Validation tab, Summary, Proposals, Borderline cases, Decisions | | to be developed |
| Notifications | sample | list, unread dot |
| Profile | server for the name and the password | personal information, password change with its rules, language, theme, notifications switch, my sessions |

- [ ] A Jury member does not see the entries of the Jury chair (validation parameters, final validation).
- [ ] The Back button returns to the previous screen.
- [ ] APK only: the icon and the launch screen show the Delibero logo.

## 5. Reporting a bug

One GitHub Issue per bug, with:

- the app (web, mobile in Chrome, phone browser or APK) and the account used;
- the steps, starting from the sign-in;
- what you expected and what happened;
- a screenshot, and for the web app the red lines of F12 > *Console*;
- for a server error, the error lines of the IntelliJ console.
