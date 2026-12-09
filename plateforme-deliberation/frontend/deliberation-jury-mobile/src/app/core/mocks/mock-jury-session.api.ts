import { Injectable } from '@angular/core';
import { Observable, delay, of } from 'rxjs';

import { JuryFile, RecentDecision } from '../models/jury-file.model';
import { JurySession } from '../models/session.model';

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

/** MOCK of the jury sessions, with the sessions of the mock-ups (drawer and "My sessions"). */
@Injectable({ providedIn: 'root' })
export class MockJurySessionApi {
  list(): Observable<JurySession[]> {
    const sessions: JurySession[] = [
      { id: 101, tag: 'N1', title: 'Engineering, Level 1', academicYear: '2025/2026', status: 'PRE_DELIBEREE', undecidedFiles: 14, decisionsRecorded: 9 },
      { id: 102, tag: 'N2', title: 'Engineering, Level 2', academicYear: '2025/2026', status: 'CLOTUREE', undecidedFiles: 0, decisionsRecorded: 18 },
      { id: 103, tag: 'N3', title: 'Engineering, Level 3', academicYear: '2025/2026', status: 'PRE_DELIBEREE', undecidedFiles: 21, decisionsRecorded: 0 },
      { id: 91, tag: 'N1', title: 'Engineering, Level 1', academicYear: '2024/2025', status: 'ARCHIVEE', undecidedFiles: 0, decisionsRecorded: 23 }
    ];
    return of(sessions).pipe(delay(100));
  }

  files(_sessionId: number): Observable<JuryFile[]> {
    const files: JuryFile[] = [
      { id: 1, fullName: 'Nguemo Tchakounte Brice', studentId: 'SJI2501-046', annualCredits: 44, totalCredits: 60, gap: 1, proposal: 'A_DELIBERER', kind: 'borderline', decided: false },
      { id: 2, fullName: 'Abega Mballa Aurélie', studentId: 'SJI2501-018', annualCredits: 43, totalCredits: 60, gap: 2, proposal: 'A_DELIBERER', kind: 'borderline', decided: false },
      { id: 3, fullName: 'Kamga Fotsing Landry', studentId: 'SJI2501-077', annualCredits: 42, totalCredits: 60, gap: 3, proposal: 'SOUS_CONDITION', kind: 'conditional', decided: false },
      { id: 4, fullName: 'Essomba Ndjock Prisca', studentId: 'SJI2501-120', annualCredits: 44, totalCredits: 60, gap: 1, proposal: 'A_DELIBERER', kind: 'borderline', decided: false },
      { id: 5, fullName: 'Mvondo Ayissi Sandrine', studentId: 'SJI2501-089', annualCredits: 42, totalCredits: 60, gap: 3, proposal: 'SOUS_CONDITION', kind: 'conditional', decided: false },
      { id: 6, fullName: 'Fouda Ateba Jordan', studentId: 'SJI2501-031', annualCredits: 51, totalCredits: 60, gap: 0, proposal: 'BLOQUE_POUR_DETTE', kind: 'debt', decided: false }
    ];
    return of(files).pipe(delay(150));
  }

  recentDecisions(_sessionId: number): Observable<RecentDecision[]> {
    const list: RecentDecision[] = [
      { fullName: 'Tsala Mbarga Erica', studentId: 'SJI2501-012', state: 'ADMIS', at: minutesAgo(18), by: 'Pauline Nkoulou' },
      { fullName: 'Owona Bella Christian', studentId: 'SJI2501-064', state: 'SOUS_CONDITION', at: minutesAgo(41), by: 'Pauline Nkoulou' },
      { fullName: 'Ngo Bassong Grace', studentId: 'SJI2501-101', state: 'ADMIS_APRES_RATTRAPAGE', at: minutesAgo(95), by: 'Pauline Nkoulou' },
      { fullName: 'Biyong Eloundou Marc', studentId: 'SJI2501-007', state: 'AJOURNE', at: minutesAgo(130), by: 'Pauline Nkoulou' }
    ];
    return of(list).pipe(delay(150));
  }
}
