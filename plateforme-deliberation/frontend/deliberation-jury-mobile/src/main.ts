import { bootstrapApplication } from '@angular/platform-browser';

import { AppComponent } from './app/app.component';
import { appConfig } from './app/app.config';
import { environment } from './environments/environment';

/** A release built with the placeholder address of environments/environment.ts can never sign in: say it plainly. */
if (environment.production && /REPLACE-WITH|example\.invalid/.test(environment.apiBaseUrl)) {
  document.body.innerHTML =
    '<p style="font:16px sans-serif;padding:24px">Delibero is not configured: set apiBaseUrl in src/environments/environment.ts to the address of the backend, then build again.</p>';
} else {
  bootstrapApplication(AppComponent, appConfig).catch((err: unknown) => console.error(err));
}
