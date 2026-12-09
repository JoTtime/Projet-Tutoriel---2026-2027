import { Injectable } from '@angular/core';
import { Role } from '../models/role.model';

const TOKEN_KEY = 'deliberation.token';
const EMAIL_KEY = 'deliberation.email';
const NAME_KEY = 'deliberation.name';
const ROLES_KEY = 'deliberation.roles';
const KEYS = [TOKEN_KEY, EMAIL_KEY, NAME_KEY, ROLES_KEY];

/**
 * Keeps the session in sessionStorage (cleared when the browser tab is closed),
 * or in localStorage when the person ticked "Remember me".
 */
@Injectable({ providedIn: 'root' })
export class TokenStorageService {
  save(token: string, email: string, roles: Role[], fullName = email, remember = false): void {
    this.clear();
    const store = remember ? localStorage : sessionStorage;
    store.setItem(TOKEN_KEY, token);
    store.setItem(EMAIL_KEY, email);
    store.setItem(NAME_KEY, fullName);
    store.setItem(ROLES_KEY, JSON.stringify(roles));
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
