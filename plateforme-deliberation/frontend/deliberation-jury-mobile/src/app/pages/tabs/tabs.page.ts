import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonTabBar, IonTabButton, IonTabs } from '@ionic/angular/standalone';

import { TranslatePipe } from '../../core/i18n/t.pipe';
import { AuthService } from '../../core/services/auth.service';
import { NotificationCenterService } from '../../core/services/notification-center.service';
import { SessionService } from '../../core/services/session.service';
import { ThemeService } from '../../core/services/theme.service';
import { IconDirective } from '../../shared/components/icon.directive';
import { curvedGlassFilter, glassFilter } from '../../shared/utils/liquid-glass';

/** Top edge of the band, in a 390 x 100 box (same curve as the mask and the rim in tabs.page.scss). */
const TOP = 'M0 30C0 14 12 4 28 4C80 4 122 10 146 22C166 32 178 40 195 40C212 40 224 32 244 22C268 10 310 4 362 4C378 4 390 14 390 30';

interface Tab {
  tab: string;
  icon: string;
  label: string;
}

/**
 * Bottom bar (style of the "smart home" reference, app colours): a clear glass band along the bottom edge whose top edge dips
 * towards the middle, where a raised round button opens the decisions. Two tabs on each side:
 * Home, Files | Validation (chair) or Alerts (member), Profile. Active tab: blue icon with a light fill, dark bold label.
 *
 * A small liquid glass lens shows up under the finger (or the mouse) while it is over the bar.
 * It slides from tab to tab, stretches while it travels and swells while pressed.
 */
@Component({
  selector: 'app-tabs',
  imports: [IonTabs, IonTabBar, IonTabButton, RouterLink, IconDirective, TranslatePipe],
  template: `
    <ion-tabs (ionTabsDidChange)="onTab($event.tab)">
      <ion-tab-bar
        slot="bottom"
        [attr.aria-label]="'tabs.main' | t"
        (pointerleave)="hover.set(null); pressed.set(false)"
        (pointerup)="pressed.set(false)"
        (pointercancel)="pressed.set(false); hover.set(null)"
      >
        <!-- The band (style of the user's "smart home" reference, colours of the app): clear glass, high at the sides,
             dipping to the middle where the round button sits. The page bends along its curved top edge (liquid glass). -->
        <span
          #band
          class="band"
          aria-hidden="true"
          [style.backdrop-filter]="bandGlass()"
          [style.-webkit-backdrop-filter]="bandGlass()"
        ></span>
        <svg class="rim" viewBox="0 0 390 100" preserveAspectRatio="none" aria-hidden="true">
          <path [attr.d]="top" />
        </svg>
        @for (t of tabs; track t.tab; let i = $index) {
          @if (i === 2) {
            <a class="center" routerLink="/screen/decisions" [attr.aria-label]="'screen.decisions.title' | t">
              <svg class="i" icon="check-circle"></svg>
            </a>
          }
          <ion-tab-button [tab]="t.tab" (pointerenter)="hover.set(i)" (pointerdown)="hover.set(i); pressed.set(true)">
            <svg class="i" [icon]="t.icon"></svg><span class="lb">{{ t.label | t }}</span>
            @if (t.tab === 'files' && files() > 0) {
              <em [attr.aria-label]="'tabs.filesBadge' | t: { count: files() }">{{ files() }}</em>
            }
          </ion-tab-button>
        }
        <span
          #lens
          class="lens"
          aria-hidden="true"
          [class.show]="hover() !== null"
          [class.press]="pressed()"
          [style.--col]="column()"
          [style.backdrop-filter]="glass()"
          [style.-webkit-backdrop-filter]="glass()"
        ></span>
      </ion-tab-bar>
    </ion-tabs>
  `,
  styleUrl: './tabs.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TabsPage {
  private readonly sessions = inject(SessionService);
  readonly isChair = inject(AuthService).isChair();
  readonly files = computed(() => this.sessions.current()?.undecidedFiles ?? 0);

  readonly tabs: Tab[] = [
    { tab: 'home', icon: 'home', label: 'tabs.home' },
    { tab: 'files', icon: 'files', label: 'tabs.files' },
    this.isChair ? { tab: 'validation', icon: 'shield', label: 'tabs.validation' } : { tab: 'alerts', icon: 'bell', label: 'tabs.alerts' },
    { tab: 'profile', icon: 'user', label: 'tabs.profile' }
  ];

  readonly active = signal(0);
  readonly hover = signal<number | null>(null);
  readonly pressed = signal(false);
  private readonly lensAt = computed(() => this.hover() ?? this.active());
  /** Column of the lens in the 5-column bar (the middle column holds the round button). */
  readonly column = computed(() => (this.lensAt() < 2 ? this.lensAt() : this.lensAt() + 1));
  /** backdrop-filter of the lens: the refraction filter, or a plain frosted glass where SVG filters are not supported. */
  readonly glass = signal('blur(2px) saturate(160%)');
  /** backdrop-filter of the band: refraction along its curved top edge, or a light frosted glass elsewhere. */
  readonly bandGlass = signal('blur(6px) saturate(160%)');
  readonly top = TOP;

  private readonly lens = viewChild<ElementRef<HTMLElement>>('lens');
  private readonly band = viewChild<ElementRef<HTMLElement>>('band');

  constructor() {
    inject(ThemeService).applyBrandFromEmail(inject(AuthService).getEmail());
    this.sessions.load();
    inject(NotificationCenterService).refresh();

    // Stretch while travelling: wide and flat half-way, then a small bounce. Slow, as in the reference video.
    let previous = -1;
    effect(() => {
      const c = this.column();
      const el = this.lens()?.nativeElement;
      if (el && previous !== -1 && previous !== c && el.animate) {
        const k = Math.min(1.6, 1.2 + Math.abs(c - previous) * 0.1);
        el.animate(
          [
            { scale: '1 1' },
            { scale: `${k} 0.8`, offset: 0.4 },
            { scale: '0.95 1.07', offset: 0.75 },
            { scale: '1 1' }
          ],
          { duration: 760, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', composite: 'add' }
        );
      }
      previous = c;
    });

    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const band = this.band()?.nativeElement;
      if (band && supportsSvgBackdrop()) {
        const updateBand = () => {
          const { width, height } = band.getBoundingClientRect();
          // the curve is drawn for a 100 px high band; the safe area below only adds height to the stretched box
          const id = width > 0 && height > 0 ? curvedGlassFilter(width, height, TOP, 390, 100, { bezel: 16, scale: 36 }) : null;
          if (id) {
            this.bandGlass.set(`url(#${id}) saturate(160%)`);
          }
        };
        const bandObserver = new ResizeObserver(updateBand);
        bandObserver.observe(band);
        destroyRef.onDestroy(() => bandObserver.disconnect());
      }
      const el = this.lens()?.nativeElement;
      if (!el) {
        return;
      }
      const update = () => {
        const { width, height } = el.getBoundingClientRect();
        if (width > 0 && height > 0 && supportsSvgBackdrop()) {
          const id = glassFilter(width, height, height / 2, { bezel: Math.min(10, height / 4), scale: 14 });
          if (id) {
            this.glass.set(`url(#${id}) saturate(140%)`);
          }
        }
      };
      const observer = new ResizeObserver(update);
      observer.observe(el);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  onTab(tab: string): void {
    const i = this.tabs.findIndex((t) => t.tab === tab);
    if (i >= 0) {
      this.active.set(i);
    }
    this.hover.set(null);
  }
}

/** SVG filters in backdrop-filter only render in Chromium. */
function supportsSvgBackdrop(): boolean {
  const ua = navigator.userAgent;
  return /Chrome|Chromium|Edg\//.test(ua) && !/Firefox/.test(ua);
}
