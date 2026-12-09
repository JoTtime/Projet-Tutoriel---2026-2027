import { Routes } from '@angular/router';

export const RAPPORTS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./rapports-home/rapports-home.component').then((m) => m.RapportsHomeComponent)
  },
  {
    path: 'pv',
    loadComponent: () =>
      import('./pv/pv.component').then((m) => m.PvComponent)
  },
  {
    path: 'statistics',
    loadComponent: () =>
      import('./statistics/statistics.component').then((m) => m.StatisticsComponent)
  }
];
