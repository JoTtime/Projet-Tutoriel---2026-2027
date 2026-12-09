import { environment } from '../../../environments/environment';

/** Base address of the REST API, from the environment files. */
export const API_BASE_URL: string = environment.apiBaseUrl;

/** true while the backend has no REST controller: the app uses the MOCK services. */
export const USE_MOCK_API: boolean = environment.useMockApi;
