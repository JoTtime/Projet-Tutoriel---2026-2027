import { Injectable, computed, inject, signal } from '@angular/core';

import { SchoolApi } from '../api/school.api';
import { MySchool } from '../models/school.model';
import { AuthService } from './auth.service';
import { ThemeService } from './theme.service';

const STORAGE_PREFIX = 'delibero.school.';

/**
 * Schools of the signed-in account, loaded from GET /api/v1/me/schools (PB-64).
 * Replaces everything previously guessed from the e-mail address: exposes the user's schools,
 * whether the account manages every school, and the currently selected school (whose colour and logo apply).
 */
@Injectable({ providedIn: 'root' })
export class SchoolContextService {
  private readonly api = inject(SchoolApi);
  private readonly auth = inject(AuthService);
  private readonly theme = inject(ThemeService);

  readonly schools = signal<MySchool[]>([]);
  readonly everySchool = signal(false);
  readonly loaded = signal(false);
  private readonly selectedId = signal<number | null>(null);

  /** Active schools first; falls back to all schools if none are active. */
  readonly currentSchool = computed<MySchool | null>(() => {
    const list = this.schools();
    if (list.length === 0) {
      return null;
    }
    const chosen = this.selectedId();
    return (
      (chosen !== null ? list.find((s) => s.id === chosen) : undefined) ??
      list.find((s) => s.active) ??
      list[0]
    );
  });

  readonly hasMultiple = computed(() => this.schools().length > 1);

  /** Loads the account's schools from the server. Silently keeps default colours on 403 (temporary password) or network error. */
  load(): void {
    if (!this.auth.hasStoredSession()) {
      return;
    }
    this.api.mySchools().subscribe({
      next: (res) => {
        this.schools.set(res.schools);
        this.everySchool.set(res.everySchool);
        this.loaded.set(true);
        const storedId = this.readStoredId();
        if (storedId !== null && res.schools.some((s) => s.id === storedId)) {
          this.selectedId.set(storedId);
        } else {
          const fallback = res.schools.find((s) => s.active) ?? res.schools[0] ?? null;
          this.selectedId.set(fallback?.id ?? null);
        }
        this.syncTheme();
      },
      error: () => {
        // 403 while changing a temporary password or offline: keep default colours without showing an error.
        this.loaded.set(true);
      }
    });
  }

  /** Reloads after creating, editing, activating/deactivating, or updating the logo of a school. */
  reload(): void {
    this.load();
  }

  /** Selects another school (remembered in this browser for the signed-in account) and applies its colour. */
  select(schoolId: number): void {
    if (!this.schools().some((s) => s.id === schoolId)) {
      return;
    }
    this.selectedId.set(schoolId);
    this.writeStoredId(schoolId);
    this.syncTheme();
  }

  /** Clears the context and restores default platform colours on sign-out. */
  clear(): void {
    this.schools.set([]);
    this.everySchool.set(false);
    this.selectedId.set(null);
    this.loaded.set(false);
    this.theme.resetColor();
  }

  /** Human-readable school label from its code, falling back to the code itself. */
  schoolName(code: string | null | undefined): string {
    if (!code) {
      return '';
    }
    const found = this.schools().find((s) => s.code.toUpperCase() === code.toUpperCase());
    return found ? found.label : code;
  }

  private syncTheme(): void {
    const current = this.currentSchool();
    this.theme.setColor(current?.color ?? 'BLUE');
  }

  private storageKey(): string {
    const email = this.auth.getEmail().trim().toLowerCase() || 'default';
    return `${STORAGE_PREFIX}${email}`;
  }

  private readStoredId(): number | null {
    try {
      const value = Number(localStorage.getItem(this.storageKey()));
      return Number.isInteger(value) && value > 0 ? value : null;
    } catch {
      return null;
    }
  }

  private writeStoredId(id: number): void {
    try {
      localStorage.setItem(this.storageKey(), String(id));
    } catch {
      /* storage unavailable */
    }
  }
}
