/** Base URL of the backend API. In development, `proxy.conf.json` forwards /api to http://localhost:8080. */
export const API_BASE_URL = '/api/v1';

/**
 * The backend has no REST controller yet (backend/.../controller holds only package-info.java).
 * While this flag is true, the data services use the mock implementations of `core/mocks/`.
 * Set it to false once POST /api/v1/auth/login and the other endpoints exist.
 */
export const USE_MOCK_API: boolean = true;

/**
 * OAuth client id of the Google Cloud project used for "Continue with Google" (Google Identity Services).
 * Empty while the school has not created it; the mock picker is used as long as USE_MOCK_API is true.
 * Only accounts already created by the Administrator can sign in: the backend matches the verified e-mail.
 */
export const GOOGLE_CLIENT_ID = '';
