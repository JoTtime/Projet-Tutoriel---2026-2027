import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { IonApp, IonRouterOutlet, Platform } from '@ionic/angular/standalone';
import { filter } from 'rxjs';

import { AuthService } from './core/services/auth.service';
import { BackNavigationService } from './core/services/back-navigation.service';
import { DrawerService } from './core/services/drawer.service';
import { ThemeService } from './core/services/theme.service';
import { SideDrawerComponent } from './shared/components/side-drawer.component';
import { StatusBarService } from './core/services/status-bar.service';

/** Pages with a dark photo header under the status bar. */
const DARK_TOP = ['/login', '/tabs/home', '/tabs/profile'];

/** Ionic modals (sheets, sub-pages) on screen or sliding in: Ionic marks the others "overlay-hidden". */
const OPEN_MODAL = 'ion-modal:not(.overlay-hidden)';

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

  constructor() {
    const statusBar = inject(StatusBarService);
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => statusBar.set(DARK_TOP.some((p) => e.urlAfterRedirects.startsWith(p))));
    // A sheet or sub-page belongs to its screen: leaving the screen closes it, so it never stays over the next one.
    this.router.events
      .pipe(filter((e) => e instanceof NavigationStart))
      .subscribe(() => document.querySelectorAll<HTMLIonModalElement>(OPEN_MODAL).forEach((m) => void m.dismiss()));

    // The session ends 12 hours after the sign-in (D16): checked every minute and when the app comes back.
    const timer = setInterval(() => this.checkExpiry(), 60_000);
    const resume = App.addListener('resume', () => this.checkExpiry());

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
      void resume.then((h) => h.remove());
      void nativeListener?.then((h) => h.remove());
      handlers.forEach((s) => s.unsubscribe());
    });
  }

  private checkExpiry(): void {
    if (this.auth.isExpired()) {
      this.auth.logout();
      void this.router.navigate(['/login'], { queryParams: { expired: 1 }, replaceUrl: true });
    }
  }
}
