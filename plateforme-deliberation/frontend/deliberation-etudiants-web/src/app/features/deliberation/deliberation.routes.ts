import { Routes } from '@angular/router';

export const DELIBERATION_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./deliberation-home/deliberation-home.component').then((m) => m.DeliberationHomeComponent)
  },
  {
    path: 'proposals',
    loadComponent: () =>
      import('./proposals/proposals.component').then((m) => m.ProposalsComponent)
  },
  {
    path: 'borderline-cases',
    loadComponent: () =>
      import('./borderline-cases/borderline-cases.component').then((m) => m.BorderlineCasesComponent)
  }
];
