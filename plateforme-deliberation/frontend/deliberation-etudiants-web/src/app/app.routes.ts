import { Routes } from '@angular/router';

import { ACCESS } from './core/config/access.config';
import { authGuard } from './core/guards/auth.guard';
import { permissionGuard } from './core/guards/permission.guard';
import { MainLayoutComponent } from './layout/main-layout/main-layout.component';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login/login.component').then((m) => m.LoginComponent)
  },
  {
    // Link of the "forgot password" e-mail: /reset-password?token=... (public, shows the new-password form)
    path: 'reset-password',
    loadComponent: () => import('./features/auth/login/login.component').then((m) => m.LoginComponent)
  },
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./features/dashboard/role-dashboards').then((m) => m.HomeComponent)
      },
      {
        path: 'settings',
        loadComponent: () => import('./features/settings/settings.component').then((m) => m.SettingsComponent)
      },
      {
        path: 'access-denied',
        loadComponent: () =>
          import('./shared/components/forbidden/forbidden.component').then((m) => m.ForbiddenComponent)
      },
      {
        path: 'administration',
        canActivate: [permissionGuard(ACCESS.administration)],
        data: { workspace: { tag: 'ADM', label: 'nav.administration' } },
        loadChildren: () =>
          import('./features/administration/administration.routes').then((m) => m.ADMINISTRATION_ROUTES)
      },
      {
        path: 'academic',
        canActivate: [permissionGuard(ACCESS.academic)],
        loadChildren: () =>
          import('./features/gestion-academique/gestion-academique.routes').then(
            (m) => m.GESTION_ACADEMIQUE_ROUTES
          )
      },
      {
        path: 'deliberation',
        canActivate: [permissionGuard(ACCESS.deliberation)],
        loadChildren: () =>
          import('./features/deliberation/deliberation.routes').then((m) => m.DELIBERATION_ROUTES)
      },
      {
        path: 'resits',
        canActivate: [permissionGuard(ACCESS.resits)],
        loadChildren: () =>
          import('./features/rattrapage/rattrapage.routes').then((m) => m.RATTRAPAGE_ROUTES)
      },
      {
        path: 'reports',
        canActivate: [permissionGuard(ACCESS.reports)],
        loadChildren: () => import('./features/rapports/rapports.routes').then((m) => m.RAPPORTS_ROUTES)
      },
      {
        path: 'audit',
        canActivate: [permissionGuard(ACCESS.audit)],
        loadChildren: () => import('./features/audit/audit.routes').then((m) => m.AUDIT_ROUTES)
      }
    ]
  },
  { path: '**', redirectTo: '' }
];
