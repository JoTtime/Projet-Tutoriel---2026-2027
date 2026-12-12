import { environment } from '../../../environments/environment';

/** Base address of the REST API, from the environment files. */
export const API_BASE_URL: string = environment.apiBaseUrl;

/** Sign-in, session and profile always use the REAL backend. This flag only covers the modules it does not serve yet (sessions, files, parameters...): while true, the app uses the MOCK services. */
export const USE_MOCK_API: boolean = environment.useMockApi;
