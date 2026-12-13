import { Location } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

/** Screens with nothing behind them: the phone's back button puts the app in the background there. */
const ROOT_SCREENS = ['/', '/login', '/tabs/home'];

/**
 * In-app history, so that the back arrows and the phone's back button both return to the screen
 * the user came from, and go to Home only when a screen was opened directly (nothing behind it).
 *
 * It mirrors the browser history: a normal navigation adds a screen, a navigation with replaceUrl
 * replaces the current one, and going back (popstate) removes the screens after the one restored.
 */
@Injectable({ providedIn: 'root' })
export class BackNavigationService {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  /** Navigation ids of the screens in the history, oldest first; the last one is on screen. */
  private readonly stack: number[] = [];

  constructor() {
    let replace = false;
    let popstate = false;
    let restoredId: number | null = null;
    this.router.events.subscribe((e) => {
      if (e instanceof NavigationStart) {
        replace = this.router.currentNavigation()?.extras.replaceUrl === true;
        popstate = e.navigationTrigger === 'popstate';
        restoredId = e.restoredState?.navigationId ?? null;
      } else if (e instanceof NavigationEnd) {
        this.record(e.id, replace, popstate, restoredId);
      }
    });
  }

  /** True when there is a screen of this app behind the current one. */
  canGoBack(): boolean {
    return this.stack.length > 1;
  }

  /** Back arrow: the previous screen, or the fallback (Home) when the screen was opened directly. */
  back(fallback = '/tabs/home'): void {
    if (this.canGoBack()) {
      this.location.back();
    } else {
      void this.router.navigateByUrl(fallback, { replaceUrl: true });
    }
  }

  /** True on Home and on the sign-in screens, where the phone's back button leaves the app. */
  isRootScreen(): boolean {
    const path = this.router.url.split(/[?#]/)[0];
    return ROOT_SCREENS.includes(path);
  }

  private record(id: number, replace: boolean, popstate: boolean, restoredId: number | null): void {
    if (popstate) {
      const index = restoredId === null ? -1 : this.stack.lastIndexOf(restoredId);
      if (index >= 0) {
        // back to a screen we know: the screens after it are gone
        this.stack.length = index + 1;
        return;
      }
      // a screen we have not seen (forward, or before the app started): count it as a new one
      this.stack.push(restoredId ?? id);
      return;
    }
    if (replace && this.stack.length > 0) {
      this.stack[this.stack.length - 1] = id;
    } else {
      this.stack.push(id);
    }
  }
}
