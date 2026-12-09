import { Routes } from '@angular/router';

export const AUDIT_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./audit-home/audit-home.component').then((m) => m.AuditHomeComponent)
  }
];
