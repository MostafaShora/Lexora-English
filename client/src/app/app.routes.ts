import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./features/dashboard/dashboard').then((module) => module.Dashboard),
  },
  {
    path: 'learn',
    loadComponent: () =>
      import('./features/placeholder/feature-placeholder').then((module) => module.FeaturePlaceholder),
  },
  {
    path: 'review',
    loadComponent: () =>
      import('./features/placeholder/feature-placeholder').then((module) => module.FeaturePlaceholder),
  },
  {
    path: 'progress',
    loadComponent: () =>
      import('./features/placeholder/feature-placeholder').then((module) => module.FeaturePlaceholder),
  },
  {
    path: 'library',
    loadComponent: () =>
      import('./features/placeholder/feature-placeholder').then((module) => module.FeaturePlaceholder),
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./features/placeholder/feature-placeholder').then((module) => module.FeaturePlaceholder),
  },
  { path: '**', redirectTo: 'dashboard' },
];
