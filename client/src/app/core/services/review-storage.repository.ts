import { Injectable } from '@angular/core';
import { ReviewRepository, ReviewPersistenceError, ReviewRepositoryError } from './review-repository';
import {
  createEmptyReviewState,
  deserializeReviewState,
  ReviewDataError,
  serializeReviewState,
} from '../../features/review/data/review-state.serializer';
import {
  ReviewCardRecord,
  ReviewEvent,
  ReviewOwnerId,
  ReviewStatistics,
  ReviewState,
} from '../../features/review/models/review.model';

@Injectable({ providedIn: 'root' })
export class LocalStorageReviewRepository extends ReviewRepository {
  async loadState(ownerId: ReviewOwnerId): Promise<ReviewState> {
    let raw: string | null;
    try {
      raw = localStorage.getItem(this.storageKey(ownerId));
    } catch (error) {
      throw new ReviewRepositoryError('Review data could not be read from local storage.', { cause: error });
    }
    return raw === null ? createEmptyReviewState(ownerId) : deserializeReviewState(raw, ownerId);
  }

  async saveSchedulerCard(ownerId: ReviewOwnerId, card: ReviewCardRecord): Promise<void> {
    await this.updateState(ownerId, (state) => {
      const existingIndex = state.cards.findIndex((entry) => entry.wordId === card.wordId);
      if (existingIndex < 0) state.cards.push(card);
      else state.cards[existingIndex] = { ...card, createdAt: state.cards[existingIndex].createdAt };
    });
  }

  async recordReview(
    ownerId: ReviewOwnerId,
    card: ReviewCardRecord,
    event: ReviewEvent,
  ): Promise<void> {
    if (card.wordId !== event.wordId) throw new ReviewDataError('Review card and event word IDs differ.');
    await this.updateState(ownerId, (state) => {
      const existingIndex = state.cards.findIndex((entry) => entry.wordId === card.wordId);
      if (existingIndex < 0) throw new ReviewDataError('Cannot record a review without an existing scheduler card.');
      if (state.history.some((entry) => entry.eventId === event.eventId)) {
        throw new ReviewDataError('This review event has already been recorded.');
      }

      state.cards[existingIndex] = { ...card, createdAt: state.cards[existingIndex].createdAt };
      state.history.push(event);
    });
  }

  async getDueCards(
    ownerId: ReviewOwnerId,
    eligibleWordIds: readonly number[],
    now: Date,
  ): Promise<ReviewCardRecord[]> {
    const state = await this.loadState(ownerId);
    const eligible = new Set(eligibleWordIds);
    return state.cards
      .filter((record) => eligible.has(record.wordId) && new Date(record.card.dueAt) <= now)
      .sort((left, right) => left.card.dueAt.localeCompare(right.card.dueAt));
  }

  async getStatistics(
    ownerId: ReviewOwnerId,
    eligibleWordIds: readonly number[],
    now: Date,
  ): Promise<ReviewStatistics> {
    const state = await this.loadState(ownerId);
    const eligible = new Set(eligibleWordIds);
    const cards = state.cards.filter((record) => eligible.has(record.wordId));
    const dueCards = cards.filter((record) => new Date(record.card.dueAt) <= now);
    const nextDueAt = cards
      .map((record) => record.card.dueAt)
      .sort((left, right) => left.localeCompare(right))[0] ?? null;
    const today = localDateKey(now);

    return {
      eligibleCardCount: cards.length,
      dueCardCount: dueCards.length,
      reviewsToday: state.history.filter((event) => localDateKey(new Date(event.reviewedAt)) === today).length,
      nextDueAt,
    };
  }

  private async updateState(
    ownerId: ReviewOwnerId,
    update: (state: ReviewState) => void,
  ): Promise<void> {
    const state = await this.loadState(ownerId);
    const next: ReviewState = {
      ...state,
      schedulerConfig: { ...state.schedulerConfig },
      cards: [...state.cards],
      history: [...state.history],
    };
    update(next);

    let serialized: string;
    try {
      serialized = serializeReviewState(next);
      localStorage.setItem(this.storageKey(ownerId), serialized);
    } catch (error) {
      if (error instanceof ReviewDataError) throw error;
      throw new ReviewPersistenceError({ cause: error });
    }
  }

  private storageKey(ownerId: ReviewOwnerId): string {
    return `lexora-review-state:${ownerId === null ? 'anonymous' : encodeURIComponent(ownerId)}`;
  }
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
