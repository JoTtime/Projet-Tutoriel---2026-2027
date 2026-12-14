import { ChangeDetectionStrategy, Component, DestroyRef, NgZone, inject } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { IonApp, IonRouterOutlet, Platform } from '@ionic/angular/standalone';
import { filter } from 'rxjs';

import { AuthApi } from './core/api/auth.api';
import { AuthService } from './core/services/auth.service';
import { BackNavigationService } from './core/services/back-navigation.service';
import { DrawerService } from './core/services/drawer.service';
import { ThemeService } from './core/services/theme.service';
import { TokenStorageService } from './core/services/token-storage.service';
import { SideDrawerComponent } from './shared/components/side-drawer.component';
import { StatusBarService } from './core/services/status-bar.service';

/** Pages with a dark photo header under the status bar. */
const DARK_TOP = ['/login', '/tabs/home', '/tabs/profile'];

/** Ionic modals (sheets, sub-pages) on screen or sliding in: Ionic marks the others "overlay-hidden". */
const OPEN_MODAL = 'ion-modal:not(.overlay-hidden)';

/** What counts as using the app (PB-07). */
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'];
const WRITE_EVERY_MS = 5_000;
/** The server is told at most once a minute that the person is still working. */
const TOUCH_EVERY_MS = 60_000;

function openModal(): HTMLIonModalElement | null {
  return document.querySelector<HTMLIonModalElement>(OPEN_MODAL);
}

@Component({
  selector: 'app-root',
  imports: [IonApp, IonRouterOutlet, SideDrawerComponent],
  template: `
    <ion-app [class.drawer-open]="drawer.open()">
      <app-side-drawer />
      <ion-router-outlet />
      <!-- Tapping the page that moved away closes the drawer -->
      <div class="drawer-scrim" aria-hidden="true" (click)="drawer.hide()"></div>
    </ion-app>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AppComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly drawer = inject(DrawerService);
  /** Applies the saved theme (light, dark or the phone's) at start-up. */
  private readonly theme = inject(ThemeService);
  private readonly storage = inject(TokenStorageService);
  private readonly authApi = inject(AuthApi);
  private readonly zone = inject(NgZone);
  private lastWrite = 0;
  private lastTouch = 0;

  constructor() {
    const statusBar = inject(StatusBarService);
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => statusBar.set(DARK_TOP.some((p) => e.urlAfterRedirects.startsWith(p))));
    // A sheet or sub-page belongs to its screen: leaving the screen closes it, so it never stays over the next one.
    this.router.events
      .pipe(filter((e) => e instanceof NavigationStart))
      .subscribe(() => document.querySelectorAll<HTMLIonModalElement>(OPEN_MODAL).forEach((m) => void m.dismiss()));

    // The session ends 12 hours after the sign-in (D16), or after the inactivity delay (PB-07, 30 min by
    // default, set on the server): checked every 15 seconds and when the app comes back to the screen.
    const timer = setInterval(() => this.checkExpiry(), 15_000);
    const resume = App.addListener('resume', () => this.checkExpiry());
    // A touch, a key or a scroll is activity; the server is told at most once a minute, so the session stays
    // open there too even on screens that do not call it.
    const onActivity = () => this.noteActivity();
    this.zone.runOutsideAngular(() =>
      ACTIVITY_EVENTS.forEach((type) => document.addEventListener(type, onActivity, { capture: true, passive: true }))
    );

    // Phone's back button. Without a "backButton" listener, Android ignores the app and simply goes back
    // in the web history (an open sheet stayed on screen and the app jumped to Home). With one, the button
    // reaches Ionic, which runs one handler, the one with the highest priority: an open sheet or sub-page
    // closes (sheets 101, Ionic overlays 100), else the drawer closes (99), else the screen goes back like
    // its back arrow (1); on Home the app goes to the background, as Android apps do.
    const nativeListener = Capacitor.isNativePlatform() ? App.addListener('backButton', () => undefined) : undefined;
    const platform = inject(Platform);
    const history = inject(BackNavigationService);
    const handlers = [
      platform.backButton.subscribeWithPriority(99, (next) => (this.drawer.open() ? this.drawer.hide() : next())),
      platform.backButton.subscribeWithPriority(1, () => {
        // A sheet still sliding in is not yet seen by Ionic's own handler: close it rather than leave the screen.
        const opening = openModal();
        if (opening) {
          void opening.dismiss(undefined, 'backdrop');
        } else if (history.isRootScreen()) {
          void App.minimizeApp();
        } else {
          history.back();
        }
      })
    ];

    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      ACTIVITY_EVENTS.forEach((type) => document.removeEventListener(type, onActivity, { capture: true }));
      void resume.then((h) => h.remove());
      void nativeListener?.then((h) => h.remove());
      handlers.forEach((s) => s.unsubscribe());
    });
  }

  private checkExpiry(): void {
    if (this.auth.isExpired()) {
      this.auth.clearSession();
      void this.router.navigate(['/login'], { queryParams: { expired: 1 }, replaceUrl: true });
    } else if (this.auth.isIdle()) {
      this.zone.run(() => {
        this.auth.logout('INACTIVITY');
        void this.router.navigate(['/login'], { queryParams: { expired: 'idle' }, replaceUrl: true });
      });
    }
  }

  private noteActivity(): void {
    if (!this.auth.isAuthenticated()) {
      return;
    }
    const now = Date.now();
    // Back from a locked phone: the first touch must not revive a session that is already over.
    if (this.auth.isIdle(now)) {
      this.checkExpiry();
      return;
    }
    if (now - this.lastWrite >= WRITE_EVERY_MS) {
      this.lastWrite = now;
      this.storage.markActivity(now);
    }
    if (now - this.lastTouch >= TOUCH_EVERY_MS) {
      this.lastTouch = now;
      this.authApi.touchSession().subscribe({ error: () => undefined });
    }
  }
}
