import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { App } from '@capacitor/app';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { filter } from 'rxjs';

import { AuthService } from './core/services/auth.service';
import { DrawerService } from './core/services/drawer.service';
import { ThemeService } from './core/services/theme.service';
import { SideDrawerComponent } from './shared/components/side-drawer.component';
import { StatusBarService } from './core/services/status-bar.service';

/** Pages with a dark photo header under the status bar. */
const DARK_TOP = ['/login', '/tabs/home', '/tabs/profile'];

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

    // The session ends 12 hours after the sign-in (D16): checked every minute and when the app comes back.
    const timer = setInterval(() => this.checkExpiry(), 60_000);
    const resume = App.addListener('resume', () => this.checkExpiry());
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      void resume.then((h) => h.remove());
    });
  }

  private checkExpiry(): void {
    if (this.auth.isExpired()) {
      this.auth.logout();
      void this.router.navigate(['/login'], { queryParams: { expired: 1 }, replaceUrl: true });
    }
  }
}
