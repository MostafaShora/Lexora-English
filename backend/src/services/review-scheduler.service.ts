import { DefaultScheduler, Grade, Rating } from 'ts-fsrs';
import {
  REVIEW_SCHEDULER_CONFIG,
  type ReviewRating,
  type SchedulerCard,
  type SchedulerLog,
} from '../types/review.types.js';

type FsrsScheduler = Awaited<ReturnType<typeof DefaultScheduler<'FSRS-7'>>>;
type FsrsCard = Parameters<FsrsScheduler['review']>[0]['card'];

export class ReviewScheduler {
  private schedulerPromise: Promise<FsrsScheduler> | undefined;

  async createCard(wordId: number, now: Date): Promise<SchedulerCard> {
    const scheduler = await this.getScheduler();
    return serializeCard(scheduler.newCard({ cardId: wordId, now }));
  }

  async review(
    card: SchedulerCard,
    rating: ReviewRating,
    now: Date,
  ): Promise<{ card: SchedulerCard; log: SchedulerLog }> {
    const scheduler = await this.getScheduler();
    const result = await scheduler.review({
      card: restoreCard(card),
      grade: this.toGrade(rating),
      now,
    });
    return {
      card: serializeCard(result.card),
      log: serializeLog(result.revlog),
    };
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

  private toGrade(rating: ReviewRating): Grade {
    switch (rating) {
      case 'again': return Rating.Again;
      case 'hard': return Rating.Hard;
      case 'good': return Rating.Good;
      case 'easy': return Rating.Easy;
    }
  }
}

function restoreCard(card: SchedulerCard): FsrsCard {
  return {
    ...card,
    dueAt: new Date(card.dueAt),
    lastReviewAt: card.lastReviewAt === null ? null : new Date(card.lastReviewAt),
  };
}

function serializeCard(card: FsrsCard): SchedulerCard {
  if (typeof card.cardId !== 'number') {
    throw new Error('FSRS returned a non-numeric vocabulary card ID.');
  }
  if (card.learningStep === undefined) {
    throw new Error('FSRS returned a card without a learning-step value.');
  }
  return {
    ...card,
    cardId: card.cardId,
    learningStep: card.learningStep,
    dueAt: card.dueAt.toISOString(),
    lastReviewAt: card.lastReviewAt?.toISOString() ?? null,
  };
}

function serializeLog(log: Awaited<ReturnType<FsrsScheduler['review']>>['revlog']): SchedulerLog {
  if (typeof log.cardId !== 'number') {
    throw new Error('FSRS returned a non-numeric review log card ID.');
  }
  return {
    ...log,
    cardId: log.cardId,
    dueAt: log.dueAt.toISOString(),
    lastReviewAt: log.lastReviewAt?.toISOString() ?? null,
    reviewTime: log.reviewTime.toISOString(),
  };
}
