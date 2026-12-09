import { Routes } from '@angular/router';

export const ADMINISTRATION_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./administration-home/administration-home.component').then((m) => m.AdministrationHomeComponent)
  },
  {
    path: 'users',
    loadComponent: () =>
      import('./users/users.component').then((m) => m.UsersComponent)
  },
  {
    path: 'academic-years',
    loadComponent: () =>
      import('./academic-years/academic-years.component').then((m) => m.AcademicYearsComponent)
  },
  {
    path: 'programmes',
    loadComponent: () =>
      import('./programs/programs.component').then((m) => m.ProgramsComponent)
  },
  {
    path: 'teaching-units',
    loadComponent: () =>
      import('./ue-catalog/ue-catalog.component').then((m) => m.UeCatalogComponent)
  },
  {
    path: 'passing-rules',
    loadComponent: () =>
      import('./rules/rules.component').then((m) => m.RulesComponent)
  }
];
