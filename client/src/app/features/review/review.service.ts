import { inject, Injectable } from '@angular/core';
import {
  REVIEW_REPOSITORY,
  ReviewRepository,
} from '../../core/services/review-repository';
import { ReviewSchedulerService } from '../../core/services/review-scheduler.service';
import {
  restoreSchedulerCard,
  serializeSchedulerCard,
  serializeSchedulerLog,
} from './data/review-state.serializer';
import {
  ReviewCardRecord,
  ReviewEvent,
  ReviewOwnerId,
  ReviewRating,
  ReviewResult,
  ReviewSession,
  ReviewStatistics,
} from './models/review.model';

interface ActiveSession {
  value: ReviewSession;
  processedWordIds: Set<number>;
}

export class ReviewSessionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReviewSessionError';
  }
}

@Injectable({ providedIn: 'root' })
export class ReviewService {
  private readonly repository: ReviewRepository = inject(REVIEW_REPOSITORY);
  private readonly scheduler = inject(ReviewSchedulerService);
  private readonly activeSessions = new Map<string, ActiveSession>();
  private readonly synchronizationTasks = new Map<string, Promise<ReviewCardRecord[]>>();
  private readonly inFlightReviews = new Set<string>();

  synchronizeEligibleWords(
    learnedWordIds: readonly number[],
    ownerId: ReviewOwnerId = null,
    now = new Date(),
  ): Promise<ReviewCardRecord[]> {
    const ownerKey = ownerId ?? 'anonymous';
    const previous = this.synchronizationTasks.get(ownerKey);
    const task = previous
      ? previous.then(
        () => this.createMissingCards(learnedWordIds, ownerId, now),
        () => this.createMissingCards(learnedWordIds, ownerId, now),
      )
      : this.createMissingCards(learnedWordIds, ownerId, now);
    this.synchronizationTasks.set(ownerKey, task);
    const cleanup = (): void => {
      if (this.synchronizationTasks.get(ownerKey) === task) {
        this.synchronizationTasks.delete(ownerKey);
      }
    };
    void task.then(cleanup, cleanup);
    return task;
  }

  async getDueCards(
    learnedWordIds: readonly number[],
    ownerId: ReviewOwnerId = null,
    now = new Date(),
  ): Promise<ReviewCardRecord[]> {
    await this.synchronizeEligibleWords(learnedWordIds, ownerId, now);
    return this.repository.getDueCards(ownerId, uniqueIds(learnedWordIds), now);
  }

  async getStatistics(
    learnedWordIds: readonly number[],
    ownerId: ReviewOwnerId = null,
    now = new Date(),
  ): Promise<ReviewStatistics> {
    await this.synchronizeEligibleWords(learnedWordIds, ownerId, now);
    return this.repository.getStatistics(ownerId, uniqueIds(learnedWordIds), now);
  }

  async startSession(
    learnedWordIds: readonly number[],
    ownerId: ReviewOwnerId = null,
    now = new Date(),
  ): Promise<ReviewSession> {
    const dueCards = await this.getDueCards(learnedWordIds, ownerId, now);
    const session: ReviewSession = {
      id: crypto.randomUUID(),
      ownerId,
      startedAt: now.toISOString(),
      wordIds: dueCards.map((record) => record.wordId),
      processedWordIds: [],
    };
    this.activeSessions.set(session.id, { value: session, processedWordIds: new Set() });
    return { ...session, wordIds: [...session.wordIds], processedWordIds: [] };
  }

  getSession(sessionId: string): ReviewSession {
    const active = this.activeSessions.get(sessionId);
    if (!active) throw new ReviewSessionError('The review session is not active.');
    return {
      ...active.value,
      wordIds: [...active.value.wordIds],
      processedWordIds: [...active.processedWordIds],
    };
  }

  closeSession(sessionId: string): void {
    this.activeSessions.delete(sessionId);
  }

  async recordRating(
    sessionId: string,
    wordId: number,
    rating: ReviewRating,
    now = new Date(),
  ): Promise<ReviewResult> {
    const active = this.activeSessions.get(sessionId);
    if (!active) throw new ReviewSessionError('The review session is not active.');
    if (!active.value.wordIds.includes(wordId)) {
      throw new ReviewSessionError('The word is not part of this review session.');
    }
    if (active.processedWordIds.has(wordId)) {
      throw new ReviewSessionError('This word has already been reviewed in this session.');
    }

    const inFlightKey = `${active.value.ownerId ?? 'anonymous'}:${wordId}`;
    if (this.inFlightReviews.has(inFlightKey)) {
      throw new ReviewSessionError('A review for this word is already being saved.');
    }
    this.inFlightReviews.add(inFlightKey);

    try {
      const state = await this.repository.loadState(active.value.ownerId);
      const current = state.cards.find((record) => record.wordId === wordId);
      if (!current) throw new ReviewSessionError('The scheduler card no longer exists.');
      if (new Date(current.card.dueAt) > now) {
        throw new ReviewSessionError('This word is no longer due for review.');
      }

      const result = await this.scheduler.review(
        restoreSchedulerCard(current.card),
        rating,
        now,
      );
      const nextCard: ReviewCardRecord = {
        wordId,
        card: serializeSchedulerCard(result.card),
        createdAt: current.createdAt,
        updatedAt: now.toISOString(),
      };
      const event: ReviewEvent = {
        eventId: `${sessionId}:${wordId}`,
        sessionId,
        wordId,
        rating,
        reviewedAt: now.toISOString(),
        previousDueAt: current.card.dueAt,
        nextDueAt: result.card.dueAt.toISOString(),
        schedulerLog: serializeSchedulerLog(result.revlog),
      };

      await this.repository.recordReview(active.value.ownerId, nextCard, event);
      active.processedWordIds.add(wordId);
      return { card: nextCard, event };
    } finally {
      this.inFlightReviews.delete(inFlightKey);
    }
  }

  private async createMissingCards(
    learnedWordIds: readonly number[],
    ownerId: ReviewOwnerId,
    now: Date,
  ): Promise<ReviewCardRecord[]> {
    const eligibleWordIds = uniqueIds(learnedWordIds);
    const state = await this.repository.loadState(ownerId);
    const knownIds = new Set(state.cards.map((record) => record.wordId));

    for (const wordId of eligibleWordIds) {
      if (knownIds.has(wordId)) continue;
      const card = await this.scheduler.createCard(wordId, now);
      const record: ReviewCardRecord = {
        wordId,
        card: serializeSchedulerCard(card),
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      await this.repository.saveSchedulerCard(ownerId, record);
      knownIds.add(wordId);
      state.cards.push(record);
    }
    const eligible = new Set(eligibleWordIds);
    return state.cards.filter((record) => eligible.has(record.wordId));
  }
}

function uniqueIds(wordIds: readonly number[]): number[] {
  return [...new Set(wordIds)];
}
