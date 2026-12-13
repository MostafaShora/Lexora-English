import { isDeepStrictEqual } from 'node:util';
import {
  OwnerIdSchema,
  ReviewCardRecordSchema,
  ReviewEventSchema,
  ReviewStatePayloadSchema,
  WordIdsSchema,
} from '../validators/review.schemas.js';
import { ReviewScheduler } from './review-scheduler.service.js';
import type { ReviewRepository } from '../repositories/review.repository.js';
import {
  REVIEW_SCHEDULER_CONFIG,
  ReviewConflictError,
  ReviewDataIntegrityError,
  ReviewNotFoundError,
  ReviewValidationError,
  type ReviewCardRecord,
  type ReviewEvent,
  type ReviewRating,
  type ReviewSnapshot,
  type ReviewStatePayload,
  type ReviewStatistics,
  type StoredReviewState,
} from '../types/review.types.js';

export interface ReviewEligibilityRepository {
  getLearnedWordIds(ownerId: string): Promise<readonly number[]>;
}

export interface ExpectedReviewResult {
  card: ReviewCardRecord;
  event: ReviewEvent;
}

export class ReviewPersistenceService {
  constructor(
    private readonly repository: ReviewRepository,
    private readonly eligibility: ReviewEligibilityRepository,
    private readonly scheduler = new ReviewScheduler(),
  ) {}

  async loadState(ownerId: string, now = new Date()): Promise<ReviewSnapshot> {
    return this.synchronizeLearnedWords(ownerId, now);
  }

  async synchronizeLearnedWords(ownerId: string, now = new Date()): Promise<ReviewSnapshot> {
    const trustedOwnerId = this.parseOwnerId(ownerId);
    this.validateDate(now);
    const learnedIds = this.parseLearnedIds(
      await this.eligibility.getLearnedWordIds(trustedOwnerId),
    );

    for (let attempt = 0; attempt < 3; attempt += 1) {
      let stored = await this.repository.findByOwner(trustedOwnerId);
      if (stored) stored = this.validateStoredState(trustedOwnerId, stored);
      const current = stored ? this.snapshot(stored) : emptySnapshot();
      const knownIds = new Set(current.state.cards.map((card) => card.wordId));
      const missingIds = learnedIds.filter((wordId) => !knownIds.has(wordId));
      if (missingIds.length === 0) return current;

      const createdAt = now.toISOString();
      const newCards = await Promise.all(missingIds.map(async (wordId): Promise<ReviewCardRecord> => ({
        wordId,
        card: await this.scheduler.createCard(wordId, now),
        createdAt,
        updatedAt: createdAt,
      })));
      const nextState: ReviewStatePayload = {
        ...current.state,
        cards: [...current.state.cards, ...newCards],
      };

      if (!stored) {
        try {
          const created = await this.repository.createForOwner(trustedOwnerId, nextState);
          return this.snapshot(this.validateStoredState(trustedOwnerId, created));
        } catch (error) {
          if (!isDuplicateOwnerError(error)) throw error;
          continue;
        }
      }

      const updated = await this.repository.replaceIfRevisionMatches(
        trustedOwnerId,
        current.revision,
        nextState,
      );
      if (updated) return this.snapshot(this.validateStoredState(trustedOwnerId, updated));
    }

    throw new ReviewConflictError('Review cards changed during synchronization; retry the request.');
  }

  async importLocalState(
    ownerId: string,
    stateValue: unknown,
  ): Promise<ReviewSnapshot> {
    const trustedOwnerId = this.parseOwnerId(ownerId);
    const state = this.parseState(stateValue);
    const learnedIds = new Set(this.parseLearnedIds(
      await this.eligibility.getLearnedWordIds(trustedOwnerId),
    ));
    if (state.cards.some((card) => !learnedIds.has(card.wordId))) {
      throw new ReviewValidationError('Imported review cards must belong to learned vocabulary for this account.');
    }

    const existing = await this.repository.findByOwner(trustedOwnerId);
    if (existing) {
      const current = this.validateStoredState(trustedOwnerId, existing);
      if (samePayload(current, state)) return this.snapshot(current);
      throw new ReviewConflictError('Review data already exists for this account; import was not applied.');
    }

    try {
      const created = await this.repository.createForOwner(trustedOwnerId, state);
      return this.snapshot(this.validateStoredState(trustedOwnerId, created));
    } catch (error) {
      if (!isDuplicateOwnerError(error)) throw error;
      const raced = await this.repository.findByOwner(trustedOwnerId);
      if (!raced) throw new ReviewConflictError();
      const current = this.validateStoredState(trustedOwnerId, raced);
      if (samePayload(current, state)) return this.snapshot(current);
      throw new ReviewConflictError('Review data already exists for this account; import was not applied.');
    }
  }

  async recordReview(
    ownerId: string,
    wordId: number,
    rating: ReviewRating,
    sessionId: string,
    reviewedAt: Date,
    expectedRevision: number,
    expectedResult: ExpectedReviewResult,
  ): Promise<ReviewSnapshot> {
    const trustedOwnerId = this.parseOwnerId(ownerId);
    const parsedCard = ReviewCardRecordSchema.safeParse(expectedResult.card);
    const parsedEvent = ReviewEventSchema.safeParse(expectedResult.event);
    if (!parsedCard.success || !parsedEvent.success) {
      throw new ReviewValidationError('The expected review result is invalid.');
    }
    this.validateDate(reviewedAt);
    if (!Number.isSafeInteger(wordId) || wordId <= 0 || !sessionId) {
      throw new ReviewValidationError('Review word and session identifiers are invalid.');
    }
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
      throw new ReviewValidationError('Review revision is invalid.');
    }
    const learnedIds = new Set(this.parseLearnedIds(
      await this.eligibility.getLearnedWordIds(trustedOwnerId),
    ));
    if (!learnedIds.has(wordId)) throw new ReviewNotFoundError('The learned review word was not found.');

    const stored = await this.repository.findByOwner(trustedOwnerId);
    if (!stored) throw new ReviewNotFoundError('The review card does not exist.');
    const current = this.validateStoredState(trustedOwnerId, stored);
    const eventId = `${sessionId}:${wordId}`;
    const priorEvent = current.history.find((event) => event.eventId === eventId);
    if (priorEvent) {
      const currentCard = current.cards.find((card) => card.wordId === wordId);
      if (
        priorEvent.rating === rating
        && priorEvent.sessionId === sessionId
        && currentCard
        && isDeepStrictEqual(currentCard, parsedCard.data)
        && isDeepStrictEqual(priorEvent, parsedEvent.data)
      ) return this.snapshot(stored);
      throw new ReviewConflictError('A different review has already been recorded for this word and session.');
    }
    if (current.revision !== expectedRevision) throw new ReviewConflictError();
    if (current.history.some((event) => event.sessionId === sessionId && event.wordId === wordId)) {
      throw new ReviewConflictError('A word can be reviewed only once per session.');
    }

    const existingCard = current.cards.find((card) => card.wordId === wordId);
    if (!existingCard) throw new ReviewNotFoundError('The review card does not exist.');
    if (new Date(existingCard.card.dueAt).getTime() > reviewedAt.getTime()) {
      throw new ReviewConflictError('This review card is not due yet.');
    }

    const result = await this.scheduler.review(existingCard.card, rating, reviewedAt);
    const card: ReviewCardRecord = {
      wordId,
      card: result.card,
      createdAt: existingCard.createdAt,
      updatedAt: reviewedAt.toISOString(),
    };
    const event: ReviewEvent = {
      eventId,
      sessionId,
      wordId,
      rating,
      reviewedAt: reviewedAt.toISOString(),
      previousDueAt: existingCard.card.dueAt,
      nextDueAt: result.card.dueAt,
      schedulerLog: result.log,
    };
    if (!isDeepStrictEqual(card, parsedCard.data) || !isDeepStrictEqual(event, parsedEvent.data)) {
      throw new ReviewConflictError('The submitted schedule does not match the configured FSRS scheduler.');
    }

    const nextState: ReviewStatePayload = {
      schemaVersion: 1,
      ownerId: null,
      schedulerConfig: REVIEW_SCHEDULER_CONFIG,
      cards: current.cards.map((entry) => entry.wordId === wordId ? card : entry),
      history: [...current.history, event],
    };
    const updated = await this.repository.replaceIfRevisionMatches(
      trustedOwnerId,
      expectedRevision,
      nextState,
    );
    if (updated) return this.snapshot(this.validateStoredState(trustedOwnerId, updated));

    const raced = await this.repository.findByOwner(trustedOwnerId);
    if (raced) {
      const racedState = this.validateStoredState(trustedOwnerId, raced);
      const racedEvent = racedState.history.find((entry) => entry.eventId === eventId);
      const racedCard = racedState.cards.find((entry) => entry.wordId === wordId);
      if (
        racedEvent
        && racedCard
        && isDeepStrictEqual(racedEvent, event)
        && isDeepStrictEqual(racedCard, card)
      ) return this.snapshot(racedState);
    }
    throw new ReviewConflictError();
  }

  async getDueCards(ownerId: string, now = new Date()): Promise<ReviewCardRecord[]> {
    const trustedOwnerId = this.parseOwnerId(ownerId);
    const snapshot = await this.synchronizeLearnedWords(trustedOwnerId, now);
    const learnedIds = new Set(this.parseLearnedIds(
      await this.eligibility.getLearnedWordIds(trustedOwnerId),
    ));
    const dueAt = now.getTime();
    return snapshot.state.cards
      .filter((record) => learnedIds.has(record.wordId) && new Date(record.card.dueAt).getTime() <= dueAt)
      .sort((left, right) => left.card.dueAt.localeCompare(right.card.dueAt));
  }

  async getStatistics(ownerId: string, now = new Date()): Promise<ReviewStatistics> {
    const trustedOwnerId = this.parseOwnerId(ownerId);
    const snapshot = await this.synchronizeLearnedWords(trustedOwnerId, now);
    const learnedIds = new Set(this.parseLearnedIds(
      await this.eligibility.getLearnedWordIds(trustedOwnerId),
    ));
    const cards = snapshot.state.cards.filter((card) => learnedIds.has(card.wordId));
    const dayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const dayEnd = dayStart + 24 * 60 * 60 * 1000;
    return {
      eligibleCardCount: cards.length,
      dueCardCount: cards.filter((card) => new Date(card.card.dueAt).getTime() <= now.getTime()).length,
      reviewsToday: snapshot.state.history.filter((event) => {
        const reviewedTime = new Date(event.reviewedAt).getTime();
        return reviewedTime >= dayStart && reviewedTime < dayEnd;
      }).length,
      nextDueAt: cards
        .map((card) => card.card.dueAt)
        .sort((left, right) => left.localeCompare(right))[0] ?? null,
    };
  }

  private parseOwnerId(ownerId: string): string {
    const result = OwnerIdSchema.safeParse(ownerId);
    if (!result.success) throw new ReviewValidationError('Authenticated account identifier is invalid.');
    return result.data;
  }

  private parseLearnedIds(ids: readonly number[]): number[] {
    const parsed = WordIdsSchema.safeParse([...ids]);
    if (!parsed.success || new Set(parsed.data).size !== parsed.data.length) {
      throw new ReviewValidationError('The learned vocabulary source returned invalid or duplicate word IDs.');
    }
    return parsed.data;
  }

  private parseState(value: unknown): ReviewStatePayload {
    const parsed = ReviewStatePayloadSchema.safeParse(value);
    if (!parsed.success) throw new ReviewValidationError('Review state is invalid or uses an unsupported schema.');
    return parsed.data;
  }

  private validateStoredState(ownerId: string, stored: StoredReviewState): StoredReviewState {
    if (stored.ownerId !== ownerId || !Number.isSafeInteger(stored.revision) || stored.revision < 0) {
      throw new ReviewDataIntegrityError('Stored review state has invalid ownership or revision metadata.');
    }
    const parsed = ReviewStatePayloadSchema.safeParse({
      schemaVersion: stored.schemaVersion,
      ownerId: null,
      schedulerConfig: stored.schedulerConfig,
      cards: stored.cards,
      history: stored.history,
    });
    if (!parsed.success) {
      throw new ReviewDataIntegrityError(
        'Persisted review data is corrupt or uses an unsupported schema.',
        { cause: parsed.error },
      );
    }
    return stored;
  }

  private snapshot(stored: StoredReviewState): ReviewSnapshot {
    return {
      state: {
        schemaVersion: stored.schemaVersion,
        ownerId: null,
        schedulerConfig: stored.schedulerConfig,
        cards: stored.cards,
        history: stored.history,
      },
      revision: stored.revision,
    };
  }

  private validateDate(date: Date): void {
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
      throw new ReviewValidationError('A valid date is required.');
    }
  }
}

function emptySnapshot(): ReviewSnapshot {
  return {
    state: {
      schemaVersion: 1,
      ownerId: null,
      schedulerConfig: REVIEW_SCHEDULER_CONFIG,
      cards: [],
      history: [],
    },
    revision: 0,
  };
}

function samePayload(stored: StoredReviewState, incoming: ReviewStatePayload): boolean {
  return isDeepStrictEqual({
    schemaVersion: stored.schemaVersion,
    schedulerConfig: stored.schedulerConfig,
    cards: stored.cards,
    history: stored.history,
  }, incoming);
}

function isDuplicateOwnerError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}
