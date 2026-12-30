import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, of, shareReplay } from 'rxjs';

import { AcademicYearApi } from '../api/academic-year.api';
import { ACCESS } from '../config/access.config';
import { AcademicYear, YearContent } from '../models/academic-year.model';
import { AuthService } from './auth.service';

const STORAGE_KEY = 'delibero.year';

function readStored(): number | null {
  try {
    const value = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isInteger(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/**
 * The academic year the user is looking at, chosen in the header. The dashboards follow it.
 * By default the open year; the choice is remembered in this browser. Choosing a past year only changes
 * what is shown: closing or archiving a year stays on the academic years page.
 */
@Injectable({ providedIn: 'root' })
export class SelectedYearService {
  private readonly api = inject(AcademicYearApi);
  private readonly auth = inject(AuthService);
  private readonly chosenId = signal<number | null>(readStored());
  private readonly contents = new Map<number, Observable<YearContent | null>>();

  /** All years, the most recent first; null until read. */
  readonly years = signal<AcademicYear[] | null>(null);

  /** The chosen year, else the open year, else the most recent one. */
  readonly selected = computed<AcademicYear | null>(() => {
    const list = this.years();
    if (!list?.length) {
      return null;
    }
    return list.find((y) => y.id === this.chosenId()) ?? list.find((y) => y.status === 'OUVERTE') ?? list[0];
  });

  /** The year before (older) and the year after (more recent) the chosen one, to browse. */
  readonly older = computed(() => this.neighbour(1));
  readonly newer = computed(() => this.neighbour(-1));

  /** Reads the years again (at sign-in, after a change on the academic years page). */
  load(): void {
    // Without the permission the server refuses and records it as an attempt: do not ask.
    if (!this.auth.can(ACCESS.years)) {
      this.years.set([]);
      return;
    }
    this.api.list().subscribe({
      next: (years) => this.setYears(years),
      error: () => this.years.set(this.years() ?? [])
    });
  }

  /** The academic years page shares the list it has just read: the header and the dashboards follow. */
  setYears(years: AcademicYear[]): void {
    this.years.set(years);
    // The counts of a year can change with it (new year, new status): read them again when shown.
    this.contents.clear();
  }

  select(id: number): void {
    this.chosenId.set(id);
    try {
      localStorage.setItem(STORAGE_KEY, String(id));
    } catch {
      /* storage unavailable */
    }
  }

  private neighbour(step: number): AcademicYear | null {
    const list = this.years() ?? [];
    const index = list.findIndex((y) => y.id === this.selected()?.id);
    return index < 0 ? null : (list[index + step] ?? null);
  }

  /**
   * What a year holds, for the screens that show it (null when it cannot be read).
   * Each year is read once, then shown at once when the user comes back to it.
   */
  contentOf(id: number): Observable<YearContent | null> {
    let content = this.contents.get(id);
    if (!content) {
      content = this.api.content(id).pipe(
        catchError(() => of(null)),
        shareReplay(1)
      );
      this.contents.set(id, content);
    }
    return content;
  }
}
