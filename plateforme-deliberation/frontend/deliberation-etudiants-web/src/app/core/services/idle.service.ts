import { Injectable, NgZone, inject } from '@angular/core';
import { Router } from '@angular/router';

import { AuthApi } from '../api/auth.api';
import { DEV_BYPASS_AUTH } from '../config/dev.config';
import { AuthService } from './auth.service';
import { TokenStorageService } from './token-storage.service';

/** What counts as using the app. */
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'];
const CHECK_EVERY_MS = 15_000;
/** The server is told at most once a minute that the person is still working. */
const TOUCH_EVERY_MS = 60_000;
const WRITE_EVERY_MS = 5_000;

/**
 * Inactivity timeout (PB-07). After the delay chosen on the server (app.security.idle-minutes-web, 30 min by
 * default) without a click, key, scroll or mouse move in any tab, the person is signed out and the sign-in page
 * says why. While they work, the server is told once a minute, so their session stays open there too.
 */
@Injectable({ providedIn: 'root' })
export class IdleService {
  private readonly auth = inject(AuthService);
  private readonly api = inject(AuthApi);
  private readonly storage = inject(TokenStorageService);
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);
  private lastWrite = 0;
  private lastTouch = 0;
  private started = false;

  start(): void {
    if (DEV_BYPASS_AUTH || this.started) {
      return;
    }
    this.started = true;
    // A session kept by "Remember me" may already be over when the browser opens again.
    this.check();
    this.zone.runOutsideAngular(() => {
      const options = { capture: true, passive: true };
      ACTIVITY_EVENTS.forEach((type) => document.addEventListener(type, () => this.onActivity(), options));
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && this.check());
      setInterval(() => this.check(), CHECK_EVERY_MS);
    });
  }

  /** True when a session exists and nothing happened for longer than its delay. */
  isIdle(now = Date.now()): boolean {
    if (!this.storage.getToken()) {
      return false;
    }
    const last = this.storage.getLastActivity();
    if (last === null) {
      this.storage.markActivity(now);
      return false;
    }
    return now - last >= this.storage.getIdleMs();
  }

  private onActivity(): void {
    if (!this.storage.getToken()) {
      return;
    }
    const now = Date.now();
    // Back from sleep: the first click must not revive a session that is already over.
    if (this.isIdle(now)) {
      this.signOut();
      return;
    }
    if (now - this.lastWrite >= WRITE_EVERY_MS) {
      this.lastWrite = now;
      this.storage.markActivity(now);
    }
    if (now - this.lastTouch >= TOUCH_EVERY_MS) {
      this.lastTouch = now;
      this.api.touchSession().subscribe({ error: () => undefined });
    }
  }

  private check(): void {
    if (this.isIdle()) {
      this.signOut();
    }
  }

  private signOut(): void {
    this.zone.run(() => {
      const returnUrl = this.router.url;
      this.auth.logout('INACTIVITY');
      const keep = returnUrl && returnUrl !== '/' && !returnUrl.startsWith('/login');
      void this.router.navigate(['/login'], { queryParams: keep ? { expired: 'idle', returnUrl } : { expired: 'idle' } });
    });
  }
}
