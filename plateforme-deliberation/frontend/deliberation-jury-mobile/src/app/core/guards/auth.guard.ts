import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * Only a signed-in jury member (or chair) with a session younger than 12 hours, and used in the last
 * minutes (PB-07), goes past the sign-in screen.
 */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  if (auth.isAuthenticated() && auth.hasMobileAccess() && !auth.isIdle()) {
    return true;
  }
  const expired = auth.isExpired() ? 1 : auth.isIdle() ? 'idle' : null;
  if (expired === 'idle') {
    auth.logout('INACTIVITY');
  } else {
    auth.clearSession();
  }
  return inject(Router).createUrlTree(['/login'], expired ? { queryParams: { expired } } : {});
};
