import { Injectable, computed, effect, inject, signal } from '@angular/core';

import { DeliberationApi } from '../api/deliberation.api';
import { ACCESS } from '../config/access.config';
import { DeliberationSession } from '../models/deliberation.model';
import { AuthService } from './auth.service';
import { SchoolContextService } from './school-context.service';
import { SelectedYearService } from './selected-year.service';

const STORAGE_PREFIX = 'delibero.session.';

/**
 * Real deliberation sessions for the active school and selected academic year (PB-64).
 * Replaces the static "Current session" placeholder in the top bar and academic dashboard.
 */
@Injectable({ providedIn: 'root' })
export class CurrentSessionService {
  private readonly api = inject(DeliberationApi);
  private readonly auth = inject(AuthService);
  private readonly yearContext = inject(SelectedYearService);
  private readonly schoolContext = inject(SchoolContextService);

  private readonly allForYear = signal<DeliberationSession[]>([]);
  private readonly chosenId = signal<number | null>(null);
  private lastLoadedYearId: number | null = null;
  readonly loading = signal(false);

  /** Deliberation sessions of the selected academic year scoped to the currently active school. */
  readonly sessions = computed<DeliberationSession[]>(() => {
    const school = this.schoolContext.currentSchool();
    const list = this.allForYear();
    if (!school) {
      return list;
    }
    return list.filter((s) => s.schoolCode.toUpperCase() === school.code.toUpperCase());
  });

  /** Active session: remembered choice if still present, else first OUVERTE session, else first session, else null. */
  readonly selected = computed<DeliberationSession | null>(() => {
    const list = this.sessions();
    if (list.length === 0) {
      return null;
    }
    const chosen = this.chosenId();
    return (
      (chosen !== null ? list.find((s) => s.id === chosen) : undefined) ??
      list.find((s) => s.status === 'OUVERTE') ??
      list[0]
    );
  });

  constructor() {
    effect(() => {
      const year = this.yearContext.selected();
      const school = this.schoolContext.currentSchool();
      if (year && this.auth.hasStoredSession() && this.auth.can(ACCESS.deliberation)) {
        if (this.lastLoadedYearId !== year.id) {
          this.loadForYear(year.id);
        }
        this.chosenId.set(this.readStoredId(school?.code, year.id));
      } else {
        this.allForYear.set([]);
        this.lastLoadedYearId = null;
      }
    });
  }

  select(sessionId: number): void {
    const year = this.yearContext.selected();
    const school = this.schoolContext.currentSchool();
    this.chosenId.set(sessionId);
    if (year) {
      this.writeStoredId(school?.code, year.id, sessionId);
    }
  }

  reload(): void {
    const year = this.yearContext.selected();
    if (year && this.auth.hasStoredSession() && this.auth.can(ACCESS.deliberation)) {
      this.loadForYear(year.id);
    }
  }

  clear(): void {
    this.allForYear.set([]);
    this.chosenId.set(null);
    this.lastLoadedYearId = null;
  }

  /** Short badge for a session (e.g. "L1", "N3"). */
  tagOf(session: DeliberationSession): string {
    const prefix = session.cycleCode ? session.cycleCode.charAt(0).toUpperCase() : 'N';
    return `${prefix}${session.level}`;
  }

  private loadForYear(yearId: number): void {
    this.lastLoadedYearId = yearId;
    this.loading.set(true);
    this.api.list(yearId).subscribe({
      next: (rows) => {
        this.allForYear.set(rows);
        this.loading.set(false);
      },
      error: () => {
        this.allForYear.set([]);
        this.loading.set(false);
      }
    });
  }

  private storageKey(schoolCode: string | undefined, yearId: number): string {
    return `${STORAGE_PREFIX}${schoolCode ?? 'all'}.${yearId}`;
  }

  private readStoredId(schoolCode: string | undefined, yearId: number): number | null {
    try {
      const value = Number(localStorage.getItem(this.storageKey(schoolCode, yearId)));
      return Number.isInteger(value) && value > 0 ? value : null;
    } catch {
      return null;
    }
  }

  private writeStoredId(schoolCode: string | undefined, yearId: number, id: number): void {
    try {
      localStorage.setItem(this.storageKey(schoolCode, yearId), String(id));
    } catch {
      /* storage unavailable */
    }
  }
}
