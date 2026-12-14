import { Injectable } from '@angular/core';
import { Role } from '../models/role.model';

const TOKEN_KEY = 'deliberation.token';
const EMAIL_KEY = 'deliberation.email';
const NAME_KEY = 'deliberation.name';
const ROLES_KEY = 'deliberation.roles';
const IDLE_KEY = 'deliberation.idleSeconds';
const KEYS = [TOKEN_KEY, EMAIL_KEY, NAME_KEY, ROLES_KEY, IDLE_KEY];
/** Last activity, shared by every tab of the browser: working in one tab keeps the others signed in. */
const ACTIVITY_KEY = 'deliberation.lastActivity';

/** Inactivity delay used when the server did not send one (PB-07). */
export const DEFAULT_IDLE_SECONDS = 30 * 60;

/**
 * Keeps the session in sessionStorage (cleared when the browser tab is closed),
 * or in localStorage when the person ticked "Remember me".
 */
@Injectable({ providedIn: 'root' })
export class TokenStorageService {
  save(token: string, email: string, roles: Role[], fullName = email, remember = false, idleSeconds = DEFAULT_IDLE_SECONDS): void {
    this.clear();
    const store = remember ? localStorage : sessionStorage;
    store.setItem(TOKEN_KEY, token);
    store.setItem(EMAIL_KEY, email);
    store.setItem(NAME_KEY, fullName);
    store.setItem(ROLES_KEY, JSON.stringify(roles));
    store.setItem(IDLE_KEY, String(idleSeconds));
    this.markActivity();
  }

  /** Inactivity delay of the session, in milliseconds. */
  getIdleMs(): number {
    const seconds = Number(this.read(IDLE_KEY));
    return (seconds > 0 ? seconds : DEFAULT_IDLE_SECONDS) * 1000;
  }

  markActivity(now = Date.now()): void {
    try {
      localStorage.setItem(ACTIVITY_KEY, String(now));
    } catch {
      /* storage full or blocked: the session then ends after the delay counted from the sign-in */
    }
  }

  /** Time (ms) of the last activity in any tab, or null if unknown. */
  getLastActivity(): number | null {
    const value = Number(localStorage.getItem(ACTIVITY_KEY));
    return value > 0 ? value : null;
  }

  /** The person changed their name or e-mail: the session keeps showing the new ones, wherever it is stored. */
  updateIdentity(email: string, fullName: string): void {
    const store = localStorage.getItem(TOKEN_KEY) !== null ? localStorage : sessionStorage;
    store.setItem(EMAIL_KEY, email);
    store.setItem(NAME_KEY, fullName);
  }

  /** The password changed: the old token was revoked by the server, keep the new one where the session lives. */
  updateToken(token: string): void {
    const store = localStorage.getItem(TOKEN_KEY) !== null ? localStorage : sessionStorage;
    store.setItem(TOKEN_KEY, token);
  }

  getToken(): string | null {
    return this.read(TOKEN_KEY);
  }

  getEmail(): string | null {
    return this.read(EMAIL_KEY);
  }

  getFullName(): string | null {
    return this.read(NAME_KEY);
  }

  getRoles(): Role[] {
    const raw = this.read(ROLES_KEY);
    if (!raw) {
      return [];
    }
    try {
      return JSON.parse(raw) as Role[];
    } catch {
      return [];
    }
  }

  clear(): void {
    KEYS.forEach((key) => {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    });
  }

  private read(key: string): string | null {
    return sessionStorage.getItem(key) ?? localStorage.getItem(key);
  }
}
