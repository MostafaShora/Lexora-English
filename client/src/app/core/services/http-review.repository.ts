import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ReviewRepository, ReviewRepositoryError } from './review-repository';
import {
  createEmptyReviewState,
  deserializeReviewState,
} from '../../features/review/data/review-state.serializer';
import {
  ReviewCardRecord,
  ReviewEvent,
  ReviewOwnerId,
  ReviewStatistics,
  ReviewState,
} from '../../features/review/models/review.model';

@Injectable({ providedIn: 'root' })
export class HttpReviewRepository extends ReviewRepository {
  private readonly http = inject(HttpClient);
  private readonly endpoint = '/api/review';

  async loadState(ownerId: ReviewOwnerId): Promise<ReviewState> {
    const snapshot = await firstValueFrom(
      this.http.get<unknown>(this.endpoint, { params: { now: new Date().toISOString() } }),
    );
    return this.readSnapshot(snapshot, ownerId).state;
  }

  async saveSchedulerCard(ownerId: ReviewOwnerId, card: ReviewCardRecord): Promise<void> {
    const state = await this.loadState(ownerId);
    if (!state.cards.some((existing) => existing.wordId === card.wordId)) {
      throw new ReviewRepositoryError(
        "The server did not find this word in the authenticated account's learned vocabulary.",
      );
    }
  }

  async recordReview(
    ownerId: ReviewOwnerId,
    card: ReviewCardRecord,
    event: ReviewEvent,
  ): Promise<void> {
    if (card.wordId !== event.wordId) {
      throw new ReviewRepositoryError('Review card and event word IDs differ.');
    }
    const snapshot = await firstValueFrom(
      this.http.get<unknown>(this.endpoint, { params: { now: event.reviewedAt } }),
    ).then((value) => this.readSnapshot(value, ownerId));
    const result = await firstValueFrom(this.http.post<unknown>(
      `${this.endpoint}/${encodeURIComponent(String(event.wordId))}/reviews`,
      {
        rating: event.rating,
        sessionId: event.sessionId,
        reviewedAt: event.reviewedAt,
        expectedRevision: snapshot.revision,
        expectedResult: { card, event },
      },
    ));
    this.readSnapshot(result, ownerId);
  }

  async getDueCards(
    ownerId: ReviewOwnerId,
    _eligibleWordIds: readonly number[],
    now: Date,
  ): Promise<ReviewCardRecord[]> {
    const response = await firstValueFrom(this.http.get<unknown>(`${this.endpoint}/due`, {
      params: { now: this.isoDate(now) },
    }));
    return this.readCardRecords(response, ownerId);
  }

  async getStatistics(
    _ownerId: ReviewOwnerId,
    _eligibleWordIds: readonly number[],
    now: Date,
  ): Promise<ReviewStatistics> {
    const value = await firstValueFrom(this.http.get<unknown>(`${this.endpoint}/statistics`, {
      params: { now: this.isoDate(now) },
    }));
    return this.readStatistics(value);
  }

  async importLocalState(
    ownerId: ReviewOwnerId,
    state: ReviewState,
    confirmed: boolean,
  ): Promise<ReviewState> {
    if (!confirmed) throw new ReviewRepositoryError('Review data migration requires explicit confirmation.');
    const response = await firstValueFrom(this.http.put<unknown>(`${this.endpoint}/migration`, {
      state: { ...state, ownerId: null },
      expectedRevision: 0,
      migrationConfirmed: true,
    }));
    return this.readSnapshot(response, ownerId).state;
  }

  private readSnapshot(value: unknown, ownerId: ReviewOwnerId): {
    state: ReviewState;
    revision: number;
  } {
    if (!isRecord(value) || !isRecord(value['state'])) {
      throw new ReviewRepositoryError('The review API returned an invalid state response.');
    }
    const revision = value['revision'];
    const wireState = value['state'];
    if (
      typeof revision !== 'number'
      || !Number.isSafeInteger(revision)
      || revision < 0
      || wireState['ownerId'] !== null
    ) {
      throw new ReviewRepositoryError('The review API returned invalid ownership or revision metadata.');
    }

    try {
      return {
        state: deserializeReviewState(
          JSON.stringify({ ...wireState, ownerId }),
          ownerId,
        ),
        revision,
      };
    } catch (error) {
      throw new ReviewRepositoryError('The review API returned an invalid or unsupported review state.', {
        cause: error,
      });
    }
  }

  private readCardRecords(value: unknown, ownerId: ReviewOwnerId): ReviewCardRecord[] {
    if (!Array.isArray(value)) {
      throw new ReviewRepositoryError('The review API returned an invalid due-card response.');
    }
    try {
      const empty = createEmptyReviewState(ownerId);
      return deserializeReviewState(
        JSON.stringify({ ...empty, cards: value }),
        ownerId,
      ).cards;
    } catch (error) {
      throw new ReviewRepositoryError('The review API returned invalid due-card data.', { cause: error });
    }
  }

  private readStatistics(value: unknown): ReviewStatistics {
    if (
      !isRecord(value)
      || !isNonNegativeInteger(value['eligibleCardCount'])
      || !isNonNegativeInteger(value['dueCardCount'])
      || !isNonNegativeInteger(value['reviewsToday'])
      || !(value['nextDueAt'] === null || isCanonicalIsoDate(value['nextDueAt']))
    ) {
      throw new ReviewRepositoryError('The review API returned invalid review statistics.');
    }
    return {
      eligibleCardCount: value['eligibleCardCount'],
      dueCardCount: value['dueCardCount'],
      reviewsToday: value['reviewsToday'],
      nextDueAt: value['nextDueAt'],
    };
  }

  private isoDate(date: Date): string {
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
      throw new ReviewRepositoryError('A valid date is required for review data requests.');
    }
    return date.toISOString();
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isCanonicalIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString() === value;
}
