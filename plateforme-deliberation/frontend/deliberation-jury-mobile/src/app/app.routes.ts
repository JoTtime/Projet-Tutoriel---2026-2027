import { Routes } from '@angular/router';

import { authGuard } from './core/guards/auth.guard';
import { chairGuard } from './core/guards/chair.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', loadComponent: () => import('./pages/welcome/welcome.page').then((m) => m.WelcomePage) },
  { path: 'login', loadComponent: () => import('./pages/login/login.page').then((m) => m.LoginPage) },
  {
    path: 'tabs',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/tabs/tabs.page').then((m) => m.TabsPage),
    children: [
      { path: 'home', loadComponent: () => import('./pages/home/home.page').then((m) => m.HomePage) },
      { path: 'files', loadComponent: () => import('./pages/files/files.page').then((m) => m.FilesPage) },
      {
        path: 'validation',
        canActivate: [chairGuard],
        loadComponent: () => import('./pages/placeholder/placeholder.page').then((m) => m.PlaceholderPage),
        data: { key: 'validation' }
      },
      { path: 'profile', loadComponent: () => import('./pages/profile/profile.page').then((m) => m.ProfilePage) },
      {
        path: 'alerts',
        loadComponent: () => import('./pages/notifications/notifications.page').then((m) => m.NotificationsPage)
      },
      { path: '', redirectTo: 'home', pathMatch: 'full' }
    ]
  },
  {
    path: 'notifications',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/notifications/notifications.page').then((m) => m.NotificationsPage)
  },
  {
    path: 'parameters',
    canActivate: [authGuard, chairGuard],
    loadComponent: () => import('./pages/parameters/parameters.page').then((m) => m.ParametersPage)
  },
  {
    path: 'screen/:key',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/placeholder/placeholder.page').then((m) => m.PlaceholderPage)
  },
  { path: '**', redirectTo: 'tabs/home' }
];
