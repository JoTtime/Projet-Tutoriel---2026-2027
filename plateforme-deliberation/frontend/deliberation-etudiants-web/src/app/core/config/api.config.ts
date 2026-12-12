/** Base URL of the backend API. In development, `proxy.conf.json` forwards /api to http://localhost:8080. */
export const API_BASE_URL = '/api/v1';

/**
 * Sign-in, session and user management (/api/v1/auth, /api/v1/me, /api/v1/users) always talk to the REAL backend.
 * This flag only covers the modules the backend does not serve yet (dashboards, academic data...): while it is true,
 * those data services use the mock implementations of `core/mocks/`. Switch it to false module by module
 * as the backend endpoints are delivered.
 */
export const USE_MOCK_API: boolean = true;

/**
 * OAuth client id of the Google Cloud project used for "Continue with Google" (Google Identity Services).
 * Empty while the school has not created it; not used: the backend has no Google sign-in.
 * Only accounts already created by the Administrator can sign in: the backend matches the verified e-mail.
 */
export const GOOGLE_CLIENT_ID = '';
