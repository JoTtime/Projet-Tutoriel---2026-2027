import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

import { SCHOOL_COLORS, SchoolColor } from '../models/school.model';

export type ThemeChoice = 'light' | 'dark' | 'system';

const KEY = 'delibero.theme';

type DocumentWithTransitions = Document & {
  startViewTransition?: (update: () => void) => { ready: Promise<void>; finished: Promise<void> };
};

/**
 * Light, dark (IntelliJ greys) or follow the system. Sets data-theme on <html>.
 * School accent colour is set through data-brand from the active school loaded by SchoolContextService (PB-64).
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT) as DocumentWithTransitions;
  private readonly media = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');

  readonly choice = signal<ThemeChoice>(this.read());
  readonly isDark = signal(false);
  readonly color = signal<SchoolColor>('BLUE');

  constructor() {
    this.apply();
    this.applyColor();
    this.media?.addEventListener?.('change', () => this.apply());
  }

  /** Applies the colour of the current school (BLUE removes data-brand so the default palette applies). */
  setColor(color: SchoolColor | null | undefined): void {
    const valid: SchoolColor = color && SCHOOL_COLORS.includes(color) ? color : 'BLUE';
    this.color.set(valid);
    this.applyColor();
  }

  /** Restores the default platform colour (used on sign-out and on the sign-in screen). */
  resetColor(): void {
    this.setColor('BLUE');
  }

  set(choice: ThemeChoice): void {
    this.choice.set(choice);
    try {
      localStorage.setItem(KEY, choice);
    } catch {
      /* storage unavailable: keep the choice for this visit only */
    }
    this.apply();
  }

  /** Same as set(), animated from the point the user clicked. */
  switchTo(choice: ThemeChoice, from?: MouseEvent): void {
    const willBeDark = choice === 'dark' || (choice === 'system' && !!this.media?.matches);
    const view = this.document.defaultView;
    const reduced = view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (willBeDark === this.isDark() || reduced || !view) {
      this.set(choice);
      return;
    }
    const html = this.document.documentElement;
    if (!this.document.startViewTransition) {
      html.classList.add('theme-fade');
      this.set(choice);
      setTimeout(() => html.classList.remove('theme-fade'), 700);
      return;
    }
    const x = from?.clientX ?? view.innerWidth / 2;
    const y = from?.clientY ?? view.innerHeight / 2;
    const r = Math.hypot(Math.max(x, view.innerWidth - x), Math.max(y, view.innerHeight - y));
    // The circle is a CSS animation of ::view-transition-new(root) (global styles), so it starts on the
    // very first frame: the new theme can never show in full before the circle has grown over it.
    html.style.setProperty('--vt-x', `${x}px`);
    html.style.setProperty('--vt-y', `${y}px`);
    html.style.setProperty('--vt-r', `${r}px`);
    html.classList.add('theme-vt');
    const transition = this.document.startViewTransition(() => this.set(choice));
    void transition.finished.finally(() => html.classList.remove('theme-vt'));
  }

  private read(): ThemeChoice {
    try {
      const saved = localStorage.getItem(KEY);
      return saved === 'dark' || saved === 'system' ? saved : 'light';
    } catch {
      return 'light';
    }
  }

  private apply(): void {
    const choice = this.choice();
    const dark = choice === 'dark' || (choice === 'system' && !!this.media?.matches);
    this.isDark.set(dark);
    this.document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }

  private applyColor(): void {
    const html = this.document.documentElement;
    const current = this.color();
    if (current === 'BLUE') {
      html.removeAttribute('data-brand');
    } else {
      html.setAttribute('data-brand', current.toLowerCase());
    }
  }
}
