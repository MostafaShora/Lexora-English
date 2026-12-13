import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { REVIEW_REPOSITORY } from './core/services/review-repository';
import { LocalStorageReviewRepository } from './core/services/review-storage.repository';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: REVIEW_REPOSITORY, useExisting: LocalStorageReviewRepository },
  ]
};
