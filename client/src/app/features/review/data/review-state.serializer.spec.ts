import { TestBed } from '@angular/core/testing';
import { ReviewSchedulerService } from '../../../core/services/review-scheduler.service';
import { createEmptyReviewState, deserializeReviewState, ReviewDataError, serializeSchedulerCard, serializeReviewState } from './review-state.serializer';

describe('review state serialization', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ providers: [ReviewSchedulerService] }).compileComponents();
  });

  it('round-trips an FSRS card using ISO date strings', async () => {
    const now = new Date('2026-12-13T10:00:00.000Z');
    const scheduler = TestBed.inject(ReviewSchedulerService);
    const card = await scheduler.createCard(42, now);
    const state = createEmptyReviewState('learner-1');
    state.cards.push({
      wordId: 42,
      card: serializeSchedulerCard(card),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });

    const restored = deserializeReviewState(serializeReviewState(state), 'learner-1');
    expect(restored.cards[0].card.dueAt).toBe(now.toISOString());
    expect(restored.cards[0].card.lastReviewAt).toBeNull();
    expect(restored.ownerId).toBe('learner-1');
  });

  it('rejects malformed, unsupported, or mismatched review data without sanitizing it', () => {
    expect(() => deserializeReviewState('{broken', null)).toThrow(ReviewDataError);
    expect(() => deserializeReviewState(JSON.stringify({ schemaVersion: 2 }), null)).toThrow(/Unsupported/);
    expect(() => deserializeReviewState(JSON.stringify({ schemaVersion: 1, ownerId: 'other' }), null)).toThrow(/different owner/);
  });
});
