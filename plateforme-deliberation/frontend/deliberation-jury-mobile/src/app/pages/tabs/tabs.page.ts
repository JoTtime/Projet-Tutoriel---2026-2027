import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonTabBar, IonTabButton, IonTabs } from '@ionic/angular/standalone';

import { ProfileApi } from '../../core/api/profile.api';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { AuthService } from '../../core/services/auth.service';
import { NotificationCenterService } from '../../core/services/notification-center.service';
import { SessionService } from '../../core/services/session.service';
import { ThemeService } from '../../core/services/theme.service';
import { IconDirective } from '../../shared/components/icon.directive';
import { curvedGlassFilter, onSizeChange } from '../../shared/utils/liquid-glass';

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
 * No hover effect: a phone has no pointer hovering over the bar.
 */
@Component({
  selector: 'app-tabs',
  imports: [IonTabs, IonTabBar, IonTabButton, RouterLink, IconDirective, TranslatePipe],
  template: `
    <ion-tabs (ionTabsDidChange)="onTab($event.tab)">
      <ion-tab-bar slot="bottom" [attr.aria-label]="'tabs.main' | t">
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
          <ion-tab-button [tab]="t.tab">
            <svg class="i" [icon]="t.icon"></svg><span class="lb">{{ t.label | t }}</span>
            @if (t.tab === 'files' && files() > 0) {
              <em [attr.aria-label]="'tabs.filesBadge' | t: { count: files() }">{{ files() }}</em>
            }
          </ion-tab-button>
        }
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
  /** backdrop-filter of the band: refraction along its curved top edge, or a light frosted glass elsewhere. */
  readonly bandGlass = signal('blur(6px) saturate(160%)');
  readonly top = TOP;

  private readonly band = viewChild<ElementRef<HTMLElement>>('band');

  constructor() {
    const auth = inject(AuthService);
    inject(ThemeService).applyBrandFromEmail(auth.getEmail());
    this.sessions.load();
    inject(NotificationCenterService).refresh();

    // The name can be changed elsewhere (the web platform, an administrator): the server's copy wins, read when the
    // app opens and each time it comes back to the front (at most every 15 s).
    const profiles = inject(ProfileApi);
    let synced = 0;
    const syncIdentity = () => {
      if (!auth.isAuthenticated() || Date.now() - synced < 15_000) {
        return;
      }
      synced = Date.now();
      profiles.me(auth.getEmail()).subscribe({
        next: (p) => auth.updateIdentity(p.email, `${p.firstName} ${p.lastName}`.trim()),
        error: () => undefined
      });
    };
    syncIdentity();
    const onVisible = () => document.visibilityState === 'visible' && syncIdentity();
    document.addEventListener('visibilitychange', onVisible);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', onVisible));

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
        destroyRef.onDestroy(onSizeChange(band, updateBand, 120));
      }
    });
  }

  onTab(tab: string): void {
    const i = this.tabs.findIndex((t) => t.tab === tab);
    if (i >= 0) {
      this.active.set(i);
    }
  }
}

/** SVG filters in backdrop-filter only render in Chromium. */
function supportsSvgBackdrop(): boolean {
  const ua = navigator.userAgent;
  return /Chrome|Chromium|Edg\//.test(ua) && !/Firefox/.test(ua);
}
