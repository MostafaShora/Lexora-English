import { Routes } from '@angular/router';
import { reviewCanDeactivateGuard } from './features/review/review.guard';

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
      import('./features/vocabulary/vocabulary').then((module) => module.Vocabulary),
  },
  {
    path: 'review',
    loadComponent: () =>
      import('./features/review/review').then((module) => module.Review),
    canDeactivate: [reviewCanDeactivateGuard],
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
