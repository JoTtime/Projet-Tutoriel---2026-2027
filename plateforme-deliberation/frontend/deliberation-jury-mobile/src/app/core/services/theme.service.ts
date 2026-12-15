import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';

export type ThemeChoice = 'light' | 'dark' | 'system';
export type BrandChoice = 'blue' | 'red';

const KEY = 'delibero.theme';
const BRAND_KEY = 'delibero.brand';

type DocumentWithTransitions = Document & {
  startViewTransition?: (update: () => void) => { ready: Promise<void>; finished: Promise<void> };
};

/**
 * Light, dark (IntelliJ greys) or follow the system. Sets data-theme on <html>.
 * A change made from a button opens the new theme as a circle from that button (View Transitions);
 * browsers without them get a short cross-fade of the colours.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT) as DocumentWithTransitions;
  private readonly media = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
  /** Number of the latest theme switch: only the latest one may end the circle (see switchTo). */
  private switchId = 0;

  readonly choice = signal<ThemeChoice>(this.read());
  readonly isDark = signal(false);
  readonly brand = signal<BrandChoice>(this.readBrand());
  readonly schoolTag = computed(() => (this.brand() === 'red' ? 'SJM' : 'SJI'));
  readonly schoolName = computed(() => (this.brand() === 'red' ? 'Saint Jean Management' : 'Saint Jean Ingénieur'));

  constructor() {
    this.apply();
    this.applyBrand();
    this.media?.addEventListener?.('change', () => this.apply());
  }

  setBrand(brand: BrandChoice): void {
    this.brand.set(brand);
    try {
      if (brand === 'red') {
        localStorage.setItem(BRAND_KEY, brand);
      } else {
        localStorage.removeItem(BRAND_KEY);
      }
    } catch {
      /* storage unavailable: keep the choice for this visit only */
    }
    this.applyBrand();
  }

  /** Switches to red for @saintjeanmanagement accounts and back to blue otherwise (reversible). */
  applyBrandFromEmail(email: string | null | undefined): void {
    const normalized = (email ?? '').trim().toLowerCase();
    this.setBrand(normalized.includes('@saintjeanmanagement') ? 'red' : 'blue');
  }

  resetBrand(): void {
    this.setBrand('blue');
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
  switchTo(choice: ThemeChoice, from?: Pick<MouseEvent, 'clientX' | 'clientY'>): void {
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
    const id = ++this.switchId;
    // The class is set inside the update, together with the theme: the picture of the old screen is taken
    // as it is, so nothing changes on screen before the circle starts.
    const transition = this.document.startViewTransition(() => {
      html.classList.add('theme-vt');
      this.set(choice);
    });
    // Two frames after the end, so the screen is fully drawn in the new theme.
    // A switch made while a circle is still growing ends the first one: that end must not remove the
    // class the new circle needs.
    void transition.finished.finally(() =>
      view.requestAnimationFrame(() =>
        view.requestAnimationFrame(() => {
          if (id === this.switchId) {
            html.classList.remove('theme-vt');
          }
        })
      )
    );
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

  private readBrand(): BrandChoice {
    try {
      return localStorage.getItem(BRAND_KEY) === 'red' ? 'red' : 'blue';
    } catch {
      return 'blue';
    }
  }

  private applyBrand(): void {
    const html = this.document.documentElement;
    if (this.brand() === 'red') {
      html.setAttribute('data-brand', 'red');
    } else {
      html.removeAttribute('data-brand');
    }
  }
}
