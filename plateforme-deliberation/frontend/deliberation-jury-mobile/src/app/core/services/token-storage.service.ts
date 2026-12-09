import { Injectable } from '@angular/core';
import { Role } from '../models/role.model';

const TOKEN_KEY = 'delibero.jury.token';
const EMAIL_KEY = 'delibero.jury.email';
const NAME_KEY = 'delibero.jury.name';
const ROLES_KEY = 'delibero.jury.roles';
const EXPIRES_KEY = 'delibero.jury.expiresAt';

/** A mobile session lasts at most 12 hours (decision D16). */
export const SESSION_MAX_MS = 12 * 60 * 60 * 1000;

/**
 * Keeps the session in sessionStorage: it ends when the app is closed, so the password is asked again
 * at each launch (D16). It also ends 12 hours after the sign-in.
 */
@Injectable({ providedIn: 'root' })
export class TokenStorageService {
  save(token: string, email: string, roles: Role[], fullName = email, now = Date.now()): void {
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(EMAIL_KEY, email);
    sessionStorage.setItem(NAME_KEY, fullName);
    sessionStorage.setItem(ROLES_KEY, JSON.stringify(roles));
    sessionStorage.setItem(EXPIRES_KEY, String(now + SESSION_MAX_MS));
  }

  getToken(): string | null {
    return sessionStorage.getItem(TOKEN_KEY);
  }

  getEmail(): string | null {
    return sessionStorage.getItem(EMAIL_KEY);
  }

  getFullName(): string | null {
    return sessionStorage.getItem(NAME_KEY);
  }

  /** Time (ms) when the session ends, or null without a session. */
  getExpiresAt(): number | null {
    const raw = sessionStorage.getItem(EXPIRES_KEY);
    return raw === null ? null : Number(raw);
  }

  getRoles(): Role[] {
    try {
      return JSON.parse(sessionStorage.getItem(ROLES_KEY) ?? '[]') as Role[];
    } catch {
      return [];
    }
  }

  clear(): void {
    [TOKEN_KEY, EMAIL_KEY, NAME_KEY, ROLES_KEY, EXPIRES_KEY].forEach((key) => sessionStorage.removeItem(key));
  }
}
