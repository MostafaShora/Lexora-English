import { CanDeactivateFn } from '@angular/router';
import type { Review } from './review';

export const reviewCanDeactivateGuard: CanDeactivateFn<Review> = (component) =>
  component.canDeactivate();
