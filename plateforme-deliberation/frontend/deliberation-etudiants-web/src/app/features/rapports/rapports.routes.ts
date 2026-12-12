import { Routes } from '@angular/router';

import { ACCESS } from '../../core/config/access.config';
import { roleGuard } from '../../core/guards/role.guard';

export const RAPPORTS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./rapports-home/rapports-home.component').then((m) => m.RapportsHomeComponent)
  },
  {
    path: 'pv',
    canActivate: [roleGuard(ACCESS.pv)],
    loadComponent: () =>
      import('./pv/pv.component').then((m) => m.PvComponent)
  },
  {
    path: 'statistics',
    loadComponent: () =>
      import('./statistics/statistics.component').then((m) => m.StatisticsComponent)
  }
];
