import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/** Only a signed-in jury member (or chair) with a session younger than 12 hours goes past the sign-in screen. */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  if (auth.isAuthenticated() && auth.hasMobileAccess()) {
    return true;
  }
  const expired = auth.isExpired();
  auth.logout();
  return inject(Router).createUrlTree(['/login'], expired ? { queryParams: { expired: 1 } } : {});
};
