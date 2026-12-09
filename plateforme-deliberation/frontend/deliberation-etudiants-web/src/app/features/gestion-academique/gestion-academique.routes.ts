import { Routes } from '@angular/router';

export const GESTION_ACADEMIQUE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./academique-home/academique-home.component').then((m) => m.AcademiqueHomeComponent)
  },
  {
    path: 'grade-import',
    loadComponent: () =>
      import('./import-notes/import-notes.component').then((m) => m.ImportNotesComponent)
  },
  {
    path: 'students',
    loadComponent: () =>
      import('./students/students.component').then((m) => m.StudentsComponent)
  },
  {
    path: 'enrollments',
    loadComponent: () =>
      import('./enrollments/enrollments.component').then((m) => m.EnrollmentsComponent)
  }
];
