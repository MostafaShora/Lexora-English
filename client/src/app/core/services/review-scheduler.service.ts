import { Injectable } from '@angular/core';
import { DefaultScheduler, Grade, Rating } from 'ts-fsrs';
import {
  REVIEW_SCHEDULER_CONFIG,
  ReviewRating,
  ReviewSchedulerCard,
} from '../../features/review/models/review.model';

type FsrsScheduler = Awaited<ReturnType<typeof DefaultScheduler<'FSRS-7'>>>;

@Injectable({ providedIn: 'root' })
export class ReviewSchedulerService {
  private schedulerPromise: Promise<FsrsScheduler> | undefined;

  async createCard(wordId: number, now: Date): Promise<ReviewSchedulerCard> {
    const scheduler = await this.getScheduler();
    return scheduler.newCard({ cardId: wordId, now });
  }

  async review(
    card: ReviewSchedulerCard,
    rating: ReviewRating,
    now: Date,
  ): Promise<ReturnType<FsrsScheduler['review']>> {
    const scheduler = await this.getScheduler();
    return scheduler.review({ card, grade: this.toFsrsRating(rating), now });
  }

  private getScheduler(): Promise<FsrsScheduler> {
    this.schedulerPromise ??= DefaultScheduler<'FSRS-7'>({
      version: REVIEW_SCHEDULER_CONFIG.modelVersion,
      desiredRetention: REVIEW_SCHEDULER_CONFIG.desiredRetention,
      enableFuzz: REVIEW_SCHEDULER_CONFIG.enableFuzz,
      enableShortTerm: REVIEW_SCHEDULER_CONFIG.enableShortTerm,
    });
    return this.schedulerPromise;
  }

  private toFsrsRating(rating: ReviewRating): Grade {
    switch (rating) {
      case 'again': return Rating.Again;
      case 'hard': return Rating.Hard;
      case 'good': return Rating.Good;
      case 'easy': return Rating.Easy;
    }
  }
}
