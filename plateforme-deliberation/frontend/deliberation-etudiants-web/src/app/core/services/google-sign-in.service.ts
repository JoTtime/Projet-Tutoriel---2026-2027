import { DOCUMENT, Injectable, inject } from '@angular/core';

import { GOOGLE_CLIENT_ID } from '../config/api.config';

interface GoogleId {
  initialize(config: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string }): void;
  prompt(listener?: (n: { isNotDisplayed(): boolean; isSkippedMoment(): boolean }) => void): void;
}

type GoogleWindow = Window & { google?: { accounts: { id: GoogleId } } };

/**
 * "Continue with Google" through Google Identity Services: returns the ID token (a signed JWT)
 * that the backend checks before opening the session. Needs GOOGLE_CLIENT_ID.
 */
@Injectable({ providedIn: 'root' })
export class GoogleSignInService {
  private readonly document = inject(DOCUMENT);
  private loading?: Promise<GoogleId>;

  get configured(): boolean {
    return GOOGLE_CLIENT_ID.length > 0;
  }

  requestIdToken(): Promise<string> {
    return this.load().then(
      (id) =>
        new Promise<string>((resolve, reject) => {
          id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r) => resolve(r.credential), ux_mode: 'popup' });
          id.prompt((n) => {
            if (n.isNotDisplayed() || n.isSkippedMoment()) {
              reject(new Error('GOOGLE_CANCELLED'));
            }
          });
        })
    );
  }

  private load(): Promise<GoogleId> {
    this.loading ??= new Promise<GoogleId>((resolve, reject) => {
      const win = this.document.defaultView as GoogleWindow;
      if (win.google?.accounts?.id) {
        resolve(win.google.accounts.id);
        return;
      }
      const script = this.document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = () => (win.google ? resolve(win.google.accounts.id) : reject(new Error('GOOGLE_UNAVAILABLE')));
      script.onerror = () => reject(new Error('GOOGLE_UNAVAILABLE'));
      this.document.head.appendChild(script);
    });
    return this.loading;
  }
}
