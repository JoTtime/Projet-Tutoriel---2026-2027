import { Injectable } from '@angular/core';
import { Observable, delay, of } from 'rxjs';

import { AppNotification } from '../models/notification.model';

const MINUTE = 60_000;
const ago = (minutes: number): string => new Date(Date.now() - minutes * MINUTE).toISOString();

/** MOCK of the notification endpoints. The list resets when the page reloads. */
@Injectable({ providedIn: 'root' })
export class MockNotificationApi {
  private items: AppNotification[] = [
    {
      id: 5,
      type: 'PARAMETERS_CHANGED',
      message: 'Pr. Nkoulou switched compensation (CPC) off for Engineering, Level 1. Proposals were recomputed.',
      createdAt: ago(25),
      readAt: null,
      deliberationId: 101,
      deliberationTag: 'N1'
    },
    {
      id: 4,
      type: 'RESIT_MARKS_RECORDED',
      message: 'Resit marks of Thermodynamics were recorded for Engineering, Level 1.',
      createdAt: ago(190),
      readAt: ago(120),
      deliberationId: 101,
      deliberationTag: 'N1'
    },
    {
      id: 3,
      type: 'DELIBERATION_CLOSED',
      message: 'Engineering, Level 2 is closed. The official PV is available.',
      createdAt: ago(60 * 26),
      readAt: ago(60 * 20),
      deliberationId: 102,
      deliberationTag: 'N2'
    },
    {
      id: 2,
      type: 'JURY_APPOINTED',
      message: 'The jury of Engineering, Level 3 is appointed and the session is open.',
      createdAt: ago(60 * 24 * 3),
      readAt: ago(60 * 24 * 3),
      deliberationId: 103,
      deliberationTag: 'N3'
    },
    {
      id: 1,
      type: 'DELIBERATION_REOPENED',
      message: 'SJM · Licence, Level 1 was reopened by the Administrator.',
      createdAt: ago(60 * 24 * 8),
      readAt: ago(60 * 24 * 7),
      deliberationId: 104,
      deliberationTag: 'L1'
    }
  ];

  list(): Observable<AppNotification[]> {
    return of(this.items.map((n) => ({ ...n }))).pipe(delay(150));
  }

  markRead(id: number): Observable<void> {
    this.items = this.items.map((n) => (n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n));
    return of(undefined);
  }

  markAllRead(): Observable<void> {
    const now = new Date().toISOString();
    this.items = this.items.map((n) => (n.readAt ? n : { ...n, readAt: now }));
    return of(undefined);
  }
}
