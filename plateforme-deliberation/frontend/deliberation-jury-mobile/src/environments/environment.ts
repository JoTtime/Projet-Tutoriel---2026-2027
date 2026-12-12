/**
 * Production settings (used by `ng build`, then copied into the Android app by Capacitor).
 *
 * In the Android app the page is served from https://localhost, so the API needs a full HTTPS address.
 * >>> SET apiBaseUrl TO YOUR DEPLOYED BACKEND (for example https://your-app.koyeb.app/api/v1) BEFORE A RELEASE. <<<
 * Sign-in and profile always use the real backend. main.ts stops the production app at start-up with a clear
 * message when this address is still the placeholder, instead of a "server cannot be reached" on every sign-in.
 */
export const environment = {
  production: true,
  /** Base address of the REST API (backend module, prefix /api/v1). */
  apiBaseUrl: 'https://REPLACE-WITH-YOUR-BACKEND-HOST/api/v1',
  /**
   * true: the jury screens (files, parameters, notifications) use the MOCK services of core/mocks, because the backend
   * has no jury module yet. Sign-in and profile are real. Switch to false when the jury endpoints are delivered.
   */
  useMockApi: true
};

