import { Injectable, inject } from '@angular/core';
import { Observable, delay, of } from 'rxjs';

import { JuryFile, RecentDecision } from '../models/jury-file.model';
import { JurySession } from '../models/session.model';
import { ThemeService } from '../services/theme.service';

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

type School = 'SJI' | 'SJM';

/** Sessions of the mock-ups (drawer and "My sessions"), one set per school. The ids are the same in both schools. */
const SESSIONS: Record<School, JurySession[]> = {
  SJI: [
    { id: 101, tag: 'N1', title: 'Engineering, Level 1', academicYear: '2025/2026', status: 'PRE_DELIBEREE', undecidedFiles: 14, decisionsRecorded: 9 },
    { id: 102, tag: 'N2', title: 'Engineering, Level 2', academicYear: '2025/2026', status: 'CLOTUREE', undecidedFiles: 0, decisionsRecorded: 18 },
    { id: 103, tag: 'N3', title: 'Engineering, Level 3', academicYear: '2025/2026', status: 'PRE_DELIBEREE', undecidedFiles: 21, decisionsRecorded: 0 },
    { id: 91, tag: 'N1', title: 'Engineering, Level 1', academicYear: '2024/2025', status: 'ARCHIVEE', undecidedFiles: 0, decisionsRecorded: 23 }
  ],
  SJM: [
    { id: 101, tag: 'L1', title: 'Management, Licence 1', academicYear: '2025/2026', status: 'PRE_DELIBEREE', undecidedFiles: 14, decisionsRecorded: 9 },
    { id: 102, tag: 'L2', title: 'Management, Licence 2', academicYear: '2025/2026', status: 'CLOTUREE', undecidedFiles: 0, decisionsRecorded: 18 },
    { id: 103, tag: 'M1', title: 'Management, Master 1', academicYear: '2025/2026', status: 'PRE_DELIBEREE', undecidedFiles: 21, decisionsRecorded: 0 },
    { id: 91, tag: 'L1', title: 'Management, Licence 1', academicYear: '2024/2025', status: 'ARCHIVEE', undecidedFiles: 0, decisionsRecorded: 23 }
  ]
};

const FILES: Record<School, JuryFile[]> = {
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
    return of(structuredClone(SESSIONS[this.school()])).pipe(delay(100));
  }

  files(_sessionId: number): Observable<JuryFile[]> {
    return of(structuredClone(FILES[this.school()])).pipe(delay(150));
  }

  recentDecisions(_sessionId: number): Observable<RecentDecision[]> {
    const list = RECENT[this.school()].map((d, i) => ({ ...d, at: minutesAgo(RECENT_MINUTES[i] ?? 0) }));
    return of(list).pipe(delay(150));
  }

  private school(): School {
    return this.theme.schoolTag();
  }
}
