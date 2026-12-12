import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { AuthService } from '../services/auth.service';

/**
 * When the backend answers 401 to a signed-in person (token expired, account deactivated or deleted),
 * the session is closed and the sign-in page opens; after signing in again the person comes back to the same page.
 * The sign-in request itself is excluded: its 401 means "wrong password" and is shown on the form.
 */
export const unauthorizedInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && !req.url.includes('/auth/login') && auth.isAuthenticated()) {
        const returnUrl = router.url;
        auth.logout();
        void router.navigate(['/login'], returnUrl && returnUrl !== '/' && !returnUrl.startsWith('/login') ? { queryParams: { returnUrl } } : {});
      }
      return throwError(() => err);
    })
  );
};
