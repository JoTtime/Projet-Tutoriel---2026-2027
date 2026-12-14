import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { AuthService } from '../services/auth.service';

/**
 * When the backend answers 401 to a signed-in person (session signed out elsewhere or idle, token expired,
 * account deactivated or deleted), the session is closed and the sign-in page opens and says why; after signing
 * in again the person comes back to the same page.
 * The sign-in request itself is excluded: its 401 means "wrong password" and is shown on the form.
 */
export const unauthorizedInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && !req.url.includes('/auth/login') && auth.isAuthenticated()) {
        const returnUrl = router.url;
        const details = (err.error as { details?: string[] } | null)?.details ?? [];
        const expired = details.includes('SESSION_IDLE') ? 'idle' : 'ended';
        auth.clearSession();
        const keep = returnUrl && returnUrl !== '/' && !returnUrl.startsWith('/login');
        void router.navigate(['/login'], { queryParams: keep ? { expired, returnUrl } : { expired } });
      }
      return throwError(() => err);
    })
  );
};
