import { Routes } from '@angular/router';

import { ACCESS } from '../../core/config/access.config';
import { permissionGuard } from '../../core/guards/permission.guard';

export const ADMINISTRATION_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./administration-home/administration-home.component').then((m) => m.AdministrationHomeComponent)
  },
  {
    path: 'schools',
    canActivate: [permissionGuard(ACCESS.schools)],
    loadComponent: () =>
      import('./schools/schools.component').then((m) => m.SchoolsComponent)
  },
  {
    path: 'schools/:id',
    canActivate: [permissionGuard(ACCESS.schools)],
    loadComponent: () =>
      import('./schools/school-detail/school-detail.component').then((m) => m.SchoolDetailComponent)
  },
  {
    path: 'users',
    canActivate: [permissionGuard(ACCESS.users)],
    loadComponent: () =>
      import('./users/users.component').then((m) => m.UsersComponent)
  },
  {
    path: 'roles',
    canActivate: [permissionGuard(ACCESS.roles)],
    loadComponent: () =>
      import('./roles/roles.component').then((m) => m.RolesComponent)
  },
  {
    path: 'academic-years',
    canActivate: [permissionGuard(ACCESS.referenceData)],
    loadComponent: () =>
      import('./academic-years/academic-years.component').then((m) => m.AcademicYearsComponent)
  },
  {
    path: 'programmes',
    canActivate: [permissionGuard(ACCESS.referenceData)],
    loadComponent: () =>
      import('./programs/programs.component').then((m) => m.ProgramsComponent)
  },
  {
    path: 'teaching-units',
    canActivate: [permissionGuard(ACCESS.referenceData)],
    loadComponent: () =>
      import('./ue-catalog/ue-catalog.component').then((m) => m.UeCatalogComponent)
  },
  {
    path: 'passing-rules',
    canActivate: [permissionGuard(ACCESS.rules)],
    loadComponent: () =>
      import('./rules/rules.component').then((m) => m.RulesComponent)
  }
];
