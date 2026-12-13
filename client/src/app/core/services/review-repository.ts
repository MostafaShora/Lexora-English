import { InjectionToken } from '@angular/core';
import {
  ReviewCardRecord,
  ReviewEvent,
  ReviewOwnerId,
  ReviewStatistics,
  ReviewState,
} from '../../features/review/models/review.model';

export abstract class ReviewRepository {
  abstract loadState(ownerId: ReviewOwnerId): Promise<ReviewState>;
  abstract saveSchedulerCard(ownerId: ReviewOwnerId, card: ReviewCardRecord): Promise<void>;
  abstract recordReview(
    ownerId: ReviewOwnerId,
    card: ReviewCardRecord,
    event: ReviewEvent,
  ): Promise<void>;
  abstract getDueCards(
    ownerId: ReviewOwnerId,
    eligibleWordIds: readonly number[],
    now: Date,
  ): Promise<ReviewCardRecord[]>;
  abstract getStatistics(
    ownerId: ReviewOwnerId,
    eligibleWordIds: readonly number[],
    now: Date,
  ): Promise<ReviewStatistics>;
}

export const REVIEW_REPOSITORY = new InjectionToken<ReviewRepository>('ReviewRepository', {
  providedIn: 'root',
  factory: () => {
    throw new Error('The review repository provider has not been configured.');
  },
});

export class ReviewRepositoryError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ReviewRepositoryError';
  }
}

export class ReviewPersistenceError extends ReviewRepositoryError {
  constructor(options?: ErrorOptions) {
    super('Review data could not be saved to local storage.', options);
    this.name = 'ReviewPersistenceError';
  }
}
