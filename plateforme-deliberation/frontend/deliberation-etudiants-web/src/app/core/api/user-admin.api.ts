import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { MockUserAdminApi } from '../mocks/mock-user-admin.api';
import { UserAccount, UserAccountDraft, UserImportPreview } from '../models/user-account.model';

/**
 * Account management by the Administrator (UC-03).
 * No backend endpoint yet: the mock implementation is used. Expected endpoints:
 * GET/POST /api/v1/users, PUT /api/v1/users/{id}, POST /api/v1/users/{id}/activation,
 * POST /api/v1/users/import/preview (multipart .xlsx) and POST /api/v1/users/import.
 * Creating an account sends a temporary password by e-mail; it must be changed at the first sign-in.
 */
@Injectable({ providedIn: 'root', useFactory: () => inject(MockUserAdminApi) })
export abstract class UserAdminApi {
  abstract list(): Observable<UserAccount[]>;
  abstract create(draft: UserAccountDraft): Observable<UserAccount>;
  abstract update(id: number, draft: UserAccountDraft): Observable<UserAccount>;
  abstract setActive(id: number, active: boolean): Observable<UserAccount>;
  abstract previewImport(file: File): Observable<UserImportPreview>;
  abstract confirmImport(preview: UserImportPreview): Observable<number>;
}
