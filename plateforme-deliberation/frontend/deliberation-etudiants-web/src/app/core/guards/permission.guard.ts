import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Permission } from '../models/permission.model';
import { AuthService } from '../services/auth.service';

/** Usage in routes: canActivate: [permissionGuard(ACCESS.users)]. One of the permissions is enough. */
export const permissionGuard =
  (permissions: Permission[]): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    return auth.can(permissions) ? true : router.createUrlTree(['/access-denied']);
  };
