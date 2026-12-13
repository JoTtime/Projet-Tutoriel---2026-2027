# Delibero: academic deliberation platform (SJI / SJM)

## 1. The product
- **Web app** (Angular 21): Administrator, Academic Officer and Auditor.
- **Android app** (Ionic 8 + Capacitor 8): Jury Chair and Jury Members.
- **API** (Spring Boot 3.5, Java 25) with a **PostgreSQL 18** database. The schema is versioned with Flyway migrations V1–V9.
- Each account has **one role** and belongs to **one school** (SJI or SJM). Its e-mail domain must match that school.
- Each role can sign in only on its own app. Signing in from the wrong app is refused and written to the audit log.

## 2. Design → implementation
- The design (class diagrams M1–M6, deployment diagram) drives the code. Module M1 (identity, security, audit) is implemented.
- Business rules are **data, not code**:
  - the permission matrix is stored in a table (`role_permission`);
  - the SJI academic regulation and the passing rules are preloaded in the database (V3, V4).

## 3. What works today (Sprint 1: 21 of 74 points fully done)
| Story | What we show |
|---|---|
| PB-01 Log in | Sign in with the e-mail or the login. Wrong credentials get one generic message. The account locks for 15 min after 5 failed attempts. A disabled account is refused and the attempt is logged. Passwords are hashed with BCrypt. |
| PB-03 User accounts | Create, edit, deactivate/reactivate and delete accounts, and reset passwords. Duplicates are refused. A temporary password is e-mailed. Existing users can be imported from a CSV file. |
| PB-04 Role and school | One role and one school per account. The SJI/SJM e-mail domain is checked. |
| PB-06 Audit log | Who, when, what, old and new value, and reason. It is **append-only**: a database trigger blocks any edit or delete. |
| PB-08 Passwords | Change your own password (eye button to show it on web and mobile). The temporary password must be changed at first sign-in. "Forgot password" sends a single-use link by e-mail. Any password change signs out every other device. |

**Partly done**
- **PB-02 Role protection:** a request outside the role is refused (403). Refusals are not yet written to the audit log.
- **PB-07 Sessions:** a session ends after 8 h on web and 12 h on mobile, and the user goes back to sign-in. Still in progress: server-side logout and the inactivity timeout.
- **PB-09 Project skeleton:** repository, migrations, navigation by role, school scoping. CI is still to do.

**Mobile app**
- Sign-in, profile and the security page.
- Phone back button and on-screen back arrows return to the previous screen.
- Bottom sheets close with a swipe down.
- The jury screens use sample data for now.

## 4. Demo script
1. **Web**, as Administrator (`Demo@2026`): create a user and show the temporary-password e-mail, then deactivate the user and show the audit log.
2. Sign in with a wrong password 5 times to show the account lock.
3. **Mobile**, as Jury Chair: sign in, open Profile → Security and change the password with the eye button. Show back navigation and swipe-down on a sheet.
4. Sign in to the web app with a jury account to show "use the application provided for your role".

## 5. Next (configuration, Sprint 1 remainder)
These go in order, because each one needs the previous:
1. **PB-10:** academic years.
2. **PB-11:** cycles, programmes, classes.
3. **PB-12:** course units (UE/EC) and credits.
4. **PB-13:** validation parameters.
5. **PB-14:** passing-rule editor.

The tables already exist and the SJI data is preloaded. What's missing is the API and the web screens.
