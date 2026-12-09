import { Routes } from '@angular/router';

export const RATTRAPAGE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./rattrapage-home/rattrapage-home.component').then((m) => m.RattrapageHomeComponent)
  },
  {
    path: 'marks',
    loadComponent: () =>
      import('./retake-grades/retake-grades.component').then((m) => m.RetakeGradesComponent)
  }
];
