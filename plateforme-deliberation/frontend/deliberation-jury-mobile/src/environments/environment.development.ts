/**
 * Development settings (used by `ng serve`).
 *
 * The relative address goes through the dev server proxy (proxy.conf.json → http://localhost:8080).
 * It works in Chrome on the PC, on a phone on the same Wi-Fi (ng serve --host 0.0.0.0) and in
 * Android live reload, because the page itself is served by the PC.
 */
export const environment = {
  production: false,
  apiBaseUrl: '/api/v1',
  /** true: the app uses the MOCK services of core/mocks for what the backend does not serve yet (sign-in and profile are real). */
  useMockApi: true
};
