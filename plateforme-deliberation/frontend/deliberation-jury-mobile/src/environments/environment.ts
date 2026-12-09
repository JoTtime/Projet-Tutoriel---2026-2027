/**
 * Production settings (used by `ng build`, then copied into the Android app by Capacitor).
 *
 * In the Android app the page is served from https://localhost, so the API needs a full
 * HTTPS address. The address below is a placeholder: set the real server before a release.
 */
export const environment = {
  production: true,
  /** Base address of the REST API (backend module, prefix /api/v1). */
  apiBaseUrl: 'https://api.example.invalid/api/v1',
  /** true: the app uses the MOCK services of core/mocks (the backend has no controller yet). */
  useMockApi: true
};
