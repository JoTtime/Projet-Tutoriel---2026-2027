import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/** Chair-only screens (parameters, final validation). A Jury Member goes back to the home screen. */
export const chairGuard: CanActivateFn = () =>
  inject(AuthService).isChair() ? true : inject(Router).createUrlTree(['/tabs/home']);
