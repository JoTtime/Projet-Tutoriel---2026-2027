import { Injectable, inject } from '@angular/core';
import { Observable, delay, of } from 'rxjs';

import { DecisionState, JuryFile, RecentDecision } from '../models/jury-file.model';
import { JurySession } from '../models/session.model';
import { ThemeService } from '../services/theme.service';

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

type School = 'SJI' | 'SJM';

/**
 * Sessions of the mock-ups (drawer and "My sessions"), one set per school. The ids are the same in both schools.
 * Their counts (files to decide, decisions recorded) are not written here: they are counted on each session's files,
 * so the badge of the Files tab, the home screen and the Files screen always show the same numbers.
 */
const SESSIONS: Record<School, Omit<JurySession, 'undecidedFiles' | 'decisionsRecorded'>[]> = {
  SJI: [
    { id: 101, tag: 'N1', title: 'Engineering, Level 1', academicYear: '2025/2026', status: 'PRE_DELIBEREE' },
    { id: 102, tag: 'N2', title: 'Engineering, Level 2', academicYear: '2025/2026', status: 'CLOTUREE' },
    { id: 103, tag: 'N3', title: 'Engineering, Level 3', academicYear: '2025/2026', status: 'PRE_DELIBEREE' },
    { id: 91, tag: 'N1', title: 'Engineering, Level 1', academicYear: '2024/2025', status: 'ARCHIVEE' }
  ],
  SJM: [
    { id: 101, tag: 'L1', title: 'Management, Licence 1', academicYear: '2025/2026', status: 'PRE_DELIBEREE' },
    { id: 102, tag: 'L2', title: 'Management, Licence 2', academicYear: '2025/2026', status: 'CLOTUREE' },
    { id: 103, tag: 'M1', title: 'Management, Master 1', academicYear: '2025/2026', status: 'PRE_DELIBEREE' },
    { id: 91, tag: 'L1', title: 'Management, Licence 1', academicYear: '2024/2025', status: 'ARCHIVEE' }
  ]
};

/** Size of each session's list (files to decide, files decided) and the start of its student numbers. */
const PLAN: Record<number, { open: number; decided: number; code: string }> = {
  101: { open: 14, decided: 9, code: '2501' },
  102: { open: 0, decided: 18, code: '2502' },
  103: { open: 21, decided: 0, code: '2503' },
  91: { open: 0, decided: 23, code: '2401' }
};

/** Credits needed to be admitted, as on the screens (the gap of a file is counted from it). */
const ADMISSION_CREDITS = 45;

interface Case {
  kind: JuryFile['kind'];
  proposal: DecisionState;
  credits: number;
}

/** Cases of the generated files, taken in turn: files still to decide, then files already decided. */
const OPEN_CASES: Case[] = [
  { kind: 'borderline', proposal: 'A_DELIBERER', credits: 44 },
  { kind: 'borderline', proposal: 'A_DELIBERER', credits: 43 },
  { kind: 'conditional', proposal: 'SOUS_CONDITION', credits: 42 },
  { kind: 'borderline', proposal: 'A_DELIBERER', credits: 44 },
  { kind: 'debt', proposal: 'BLOQUE_POUR_DETTE', credits: 52 },
  { kind: 'conditional', proposal: 'SOUS_CONDITION', credits: 41 }
];
const DECIDED_CASES: Case[] = [
  { kind: 'borderline', proposal: 'ADMIS', credits: 44 },
  { kind: 'conditional', proposal: 'SOUS_CONDITION', credits: 42 },
  { kind: 'borderline', proposal: 'ADMIS_APRES_RATTRAPAGE', credits: 43 },
  { kind: 'borderline', proposal: 'AJOURNE', credits: 40 },
  { kind: 'borderline', proposal: 'ADMIS', credits: 43 }
];
const CASE_OF_DECISION: Partial<Record<DecisionState, Case>> = Object.fromEntries(DECIDED_CASES.map((c) => [c.proposal, c]));

const SURNAMES = [
  'Abena', 'Atangana', 'Bekono', 'Bilong', 'Ekotto', 'Eloundou', 'Essono', 'Etoundi', 'Fotso', 'Kamdem', 'Mbarga', 'Mbida',
  'Mengue', 'Minko', 'Nana', 'Ndongo', 'Ngono', 'Njoya', 'Nkolo', 'Onana', 'Owona', 'Tchinda', 'Tsala', 'Zambo', 'Ayissi'
];
const GIVEN_NAMES = [
  'Arnaud', 'Brenda', 'Cédric', 'Diane', 'Éric', 'Flore', 'Gaël', 'Hélène', 'Ivan', 'Josiane', 'Kevin',
  'Linda', 'Martial', 'Nadège', 'Olivier', 'Patricia', 'Rodrigue', 'Sandra', 'Thierry', 'Valérie', 'Wilfried', 'Yannick'
];

/** The six cases of the mock-ups: the first files to decide of the current session (101). */
const FIRST_CASES: Record<School, JuryFile[]> = {
  SJI: [
    { id: 1, fullName: 'Nguemo Tchakounte Brice', studentId: 'SJI2501-046', annualCredits: 44, totalCredits: 60, gap: 1, proposal: 'A_DELIBERER', kind: 'borderline', decided: false },
    { id: 2, fullName: 'Abega Mballa Aurélie', studentId: 'SJI2501-018', annualCredits: 43, totalCredits: 60, gap: 2, proposal: 'A_DELIBERER', kind: 'borderline', decided: false },
    { id: 3, fullName: 'Kamga Fotsing Landry', studentId: 'SJI2501-077', annualCredits: 42, totalCredits: 60, gap: 3, proposal: 'SOUS_CONDITION', kind: 'conditional', decided: false },
    { id: 4, fullName: 'Essomba Ndjock Prisca', studentId: 'SJI2501-120', annualCredits: 44, totalCredits: 60, gap: 1, proposal: 'A_DELIBERER', kind: 'borderline', decided: false },
    { id: 5, fullName: 'Mvondo Ayissi Sandrine', studentId: 'SJI2501-089', annualCredits: 42, totalCredits: 60, gap: 3, proposal: 'SOUS_CONDITION', kind: 'conditional', decided: false },
    { id: 6, fullName: 'Fouda Ateba Jordan', studentId: 'SJI2501-031', annualCredits: 51, totalCredits: 60, gap: 0, proposal: 'BLOQUE_POUR_DETTE', kind: 'debt', decided: false }
  ],
  SJM: [
    { id: 1, fullName: 'Ngo Bassong Marie-Claire', studentId: 'SJM2501-031', annualCredits: 44, totalCredits: 60, gap: 1, proposal: 'A_DELIBERER', kind: 'borderline', decided: false },
    { id: 2, fullName: 'Fouda Ateba Christian', studentId: 'SJM2501-007', annualCredits: 43, totalCredits: 60, gap: 2, proposal: 'A_DELIBERER', kind: 'borderline', decided: false },
    { id: 3, fullName: 'Tchoupo Kamdem Rosine', studentId: 'SJM2501-064', annualCredits: 42, totalCredits: 60, gap: 3, proposal: 'SOUS_CONDITION', kind: 'conditional', decided: false },
    { id: 4, fullName: 'Owona Mballa Patrick', studentId: 'SJM2501-112', annualCredits: 44, totalCredits: 60, gap: 1, proposal: 'A_DELIBERER', kind: 'borderline', decided: false },
    { id: 5, fullName: 'Ebode Nkolo Vanessa', studentId: 'SJM2501-095', annualCredits: 42, totalCredits: 60, gap: 3, proposal: 'SOUS_CONDITION', kind: 'conditional', decided: false },
    { id: 6, fullName: 'Mbia Essono Gabriel', studentId: 'SJM2501-058', annualCredits: 51, totalCredits: 60, gap: 0, proposal: 'BLOQUE_POUR_DETTE', kind: 'debt', decided: false }
  ]
};

const RECENT: Record<School, Omit<RecentDecision, 'at'>[]> = {
  SJI: [
    { fullName: 'Tsala Mbarga Erica', studentId: 'SJI2501-012', state: 'ADMIS', by: 'Pauline Nkoulou' },
    { fullName: 'Owona Bella Christian', studentId: 'SJI2501-064', state: 'SOUS_CONDITION', by: 'Pauline Nkoulou' },
    { fullName: 'Ngo Bassong Grace', studentId: 'SJI2501-101', state: 'ADMIS_APRES_RATTRAPAGE', by: 'Pauline Nkoulou' },
    { fullName: 'Biyong Eloundou Marc', studentId: 'SJI2501-007', state: 'AJOURNE', by: 'Pauline Nkoulou' }
  ],
  SJM: [
    { fullName: 'Atangana Ndzie Laure', studentId: 'SJM2501-014', state: 'ADMIS', by: 'Pierre Ewane' },
    { fullName: 'Nkodo Mevaa Steve', studentId: 'SJM2501-076', state: 'SOUS_CONDITION', by: 'Pierre Ewane' },
    { fullName: 'Eyenga Abena Sylvie', studentId: 'SJM2501-103', state: 'ADMIS_APRES_RATTRAPAGE', by: 'Pierre Ewane' },
    { fullName: 'Manga Bilong Hervé', studentId: 'SJM2501-022', state: 'AJOURNE', by: 'Pierre Ewane' }
  ]
};
const RECENT_MINUTES = [18, 41, 95, 130];

/**
 * MOCK of the jury sessions. The sample follows the school of the signed-in account (same rule as the colours:
 * an @saintjeanmanagement address is SJM), so each jury only sees the sessions and students of its own school.
 */
@Injectable({ providedIn: 'root' })
export class MockJurySessionApi {
  private readonly theme = inject(ThemeService);

  list(): Observable<JurySession[]> {
    const school = this.school();
    const sessions = SESSIONS[school].map((s) => {
      const files = filesOf(school, s.id);
      return { ...s, undecidedFiles: files.filter((f) => !f.decided).length, decisionsRecorded: files.filter((f) => f.decided).length };
    });
    return of(sessions).pipe(delay(100));
  }

  files(sessionId: number): Observable<JuryFile[]> {
    return of(structuredClone(filesOf(this.school(), sessionId))).pipe(delay(150));
  }

  recentDecisions(_sessionId: number): Observable<RecentDecision[]> {
    const list = RECENT[this.school()].map((d, i) => ({ ...d, at: minutesAgo(RECENT_MINUTES[i] ?? 0) }));
    return of(list).pipe(delay(150));
  }

  private school(): School {
    return this.theme.schoolTag();
  }
}

const built = new Map<string, JuryFile[]>();

/** Files of one session, built once: the cases of the mock-ups (current session), then generated students. */
function filesOf(school: School, sessionId: number): JuryFile[] {
  const key = `${school}-${sessionId}`;
  let list = built.get(key);
  if (!list) {
    list = buildFiles(school, sessionId);
    built.set(key, list);
  }
  return list;
}

function buildFiles(school: School, sessionId: number): JuryFile[] {
  const plan = PLAN[sessionId] ?? { open: 0, decided: 0, code: '2501' };
  const list: JuryFile[] = [];
  const usedIds = new Set<string>();
  const add = (fullName: string, studentId: string, c: Case, decided: boolean) => {
    usedIds.add(studentId);
    list.push({
      id: list.length + 1,
      fullName,
      studentId,
      annualCredits: c.credits,
      totalCredits: 60,
      gap: Math.max(0, ADMISSION_CREDITS - c.credits),
      proposal: c.proposal,
      kind: c.kind,
      decided
    });
  };
  if (sessionId === 101) {
    for (const f of FIRST_CASES[school]) {
      usedIds.add(f.studentId);
      list.push({ ...f, id: list.length + 1 });
    }
    // The decisions listed on the home screen are among the decided files.
    for (const d of RECENT[school]) {
      add(d.fullName, d.studentId, CASE_OF_DECISION[d.state] ?? DECIDED_CASES[0]!, true);
    }
  }
  let seed = sessionId * 7;
  const nextStudent = (): [string, string] => {
    seed += 1;
    const first = SURNAMES[(seed * 7) % SURNAMES.length]!;
    let second = SURNAMES[(seed * 11 + 3) % SURNAMES.length]!;
    if (second === first) {
      second = SURNAMES[(seed * 11 + 4) % SURNAMES.length]!;
    }
    let n = (seed * 37) % 150;
    let id = '';
    do {
      n = (n % 150) + 1;
      id = `${school}${plan.code}-${String(n).padStart(3, '0')}`;
    } while (usedIds.has(id));
    return [`${first} ${second} ${GIVEN_NAMES[(seed * 5 + 1) % GIVEN_NAMES.length]}`, id];
  };
  for (let i = list.filter((f) => !f.decided).length; i < plan.open; i++) {
    add(...nextStudent(), OPEN_CASES[i % OPEN_CASES.length]!, false);
  }
  for (let i = list.filter((f) => f.decided).length; i < plan.decided; i++) {
    add(...nextStudent(), DECIDED_CASES[i % DECIDED_CASES.length]!, true);
  }
  return list;
}
