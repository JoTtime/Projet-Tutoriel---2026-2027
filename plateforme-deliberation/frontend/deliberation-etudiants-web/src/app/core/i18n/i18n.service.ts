import { Injectable, computed, signal } from '@angular/core';

import en from './en.json';
import fr from './fr.json';

export type Lang = 'en' | 'fr';
export type TranslateParams = Record<string, string | number>;

const STORAGE_KEY = 'delibero.lang';
const DICTIONARIES: Record<Lang, Record<string, string>> = { en, fr };

/**
 * Small runtime translation service (same file in the web and mobile apps).
 * English is the default; the choice is saved in localStorage. Decision codes (ADMIS, AJOURNE...) stay French.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  readonly lang = signal<Lang>(readStoredLang());
  readonly locale = computed(() => (this.lang() === 'fr' ? 'fr-FR' : 'en-GB'));

  constructor() {
    setDocumentLang(this.lang());
  }

  use(lang: Lang): void {
    this.lang.set(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Private mode: the choice lasts for this page only.
    }
    setDocumentLang(lang);
  }

  /** Text of a key, with {name} placeholders replaced. Falls back to English, then to the key itself. */
  t(key: string, params?: TranslateParams): string {
    const text = DICTIONARIES[this.lang()][key] ?? DICTIONARIES.en[key] ?? key;
    return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match)) : text;
  }

  /** Picks "key.one" or "key.other" with the plural rule of the language ({count} is set). */
  plural(key: string, count: number, params?: TranslateParams): string {
    const form = new Intl.PluralRules(this.locale()).select(count) === 'one' ? 'one' : 'other';
    return this.t(`${key}.${form}`, { count, ...params });
  }

  time(iso: string): string {
    return new Date(iso).toLocaleTimeString(this.locale(), { hour: '2-digit', minute: '2-digit' });
  }

  date(iso: string): string {
    return new Date(iso).toLocaleDateString(this.locale(), { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /** "Today, 08:42", "Yesterday", "Last week"... as in the mock-ups. */
  signInLabel(iso: string | null, now = new Date()): string {
    if (!iso) {
      return this.t('time.never');
    }
    const days = Math.floor((startOfDay(now) - startOfDay(new Date(iso))) / 86_400_000);
    if (days <= 0) {
      return this.t('time.todayAt', { time: this.time(iso) });
    }
    if (days === 1) {
      return this.t('time.yesterday');
    }
    if (days < 7) {
      return this.t('time.daysAgo', { count: days });
    }
    if (days < 14) {
      return this.t('time.lastWeek');
    }
    if (days < 31) {
      return this.t('time.weeksAgo', { count: Math.floor(days / 7) });
    }
    return days < 62 ? this.t('time.lastMonth') : this.date(iso);
  }

  /** "25 min ago", "3 h ago", "Yesterday"... for notifications. */
  timeAgo(iso: string, now = new Date()): string {
    const minutes = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
    if (minutes < 1) {
      return this.t('time.justNow');
    }
    if (minutes < 60) {
      return this.t('time.minAgo', { count: minutes });
    }
    const hours = Math.round(minutes / 60);
    if (hours < 24) {
      return this.t('time.hoursAgo', { count: hours });
    }
    const days = Math.round(hours / 24);
    return days === 1 ? this.t('time.yesterday') : this.t('time.daysAgo', { count: days });
  }
}

function readStoredLang(): Lang {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'fr' ? 'fr' : 'en';
  } catch {
    return 'en';
  }
}

function setDocumentLang(lang: Lang): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
