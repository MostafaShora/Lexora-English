import { TestBed } from '@angular/core/testing';
import { LocalStorageReviewRepository } from '../../core/services/review-storage.repository';
import { REVIEW_REPOSITORY } from '../../core/services/review-repository';
import { ReviewSchedulerService } from '../../core/services/review-scheduler.service';
import { ReviewService, ReviewSessionError } from './review.service';

describe('ReviewService', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      providers: [
        ReviewService,
        ReviewSchedulerService,
        LocalStorageReviewRepository,
        { provide: REVIEW_REPOSITORY, useExisting: LocalStorageReviewRepository },
      ],
    }).compileComponents();
  });

  it('creates immediately due cards for learned words without inventing review history', async () => {
    const service = TestBed.inject(ReviewService);
    const repository = TestBed.inject(LocalStorageReviewRepository);
    const now = new Date('2026-12-13T10:00:00.000Z');

    await service.synchronizeEligibleWords([2, 8, 9, 2], null, now);

    const state = await repository.loadState(null);
    expect(state.cards.map((record) => record.wordId).sort()).toEqual([2, 8, 9]);
    expect(state.cards.every((record) => record.card.dueAt === now.toISOString())).toBe(true);
    expect(state.history).toEqual([]);
  });

  it('returns only due cards that are in the learned eligibility list', async () => {
    const service = TestBed.inject(ReviewService);
    const now = new Date('2026-12-13T10:00:00.000Z');

    const due = await service.getDueCards([1], null, now);
    const none = await service.getDueCards([], null, now);

    expect(due.map((record) => record.wordId)).toEqual([1]);
    expect(none).toEqual([]);
  });

  it('maps all four ratings, persists each schedule immediately, and rejects duplicate session reviews', async () => {
    const service = TestBed.inject(ReviewService);
    const repository = TestBed.inject(LocalStorageReviewRepository);
    const now = new Date('2026-12-13T10:00:00.000Z');
    const ratings = [
      { wordId: 1, rating: 'again' as const, expected: 1 },
      { wordId: 2, rating: 'hard' as const, expected: 2 },
      { wordId: 3, rating: 'good' as const, expected: 3 },
      { wordId: 4, rating: 'easy' as const, expected: 4 },
    ];
    const session = await service.startSession(ratings.map((item) => item.wordId), null, now);

    for (const item of ratings) {
      const result = await service.recordRating(session.id, item.wordId, item.rating, now);
      expect(result.event.schedulerLog.rating).toBe(item.expected);
      expect(new Date(result.card.card.dueAt).getTime()).toBeGreaterThan(now.getTime());
      await expect(service.recordRating(session.id, item.wordId, item.rating, now)).rejects.toThrow(ReviewSessionError);
    }

    const state = await repository.loadState(null);
    expect(state.history).toHaveLength(4);
    expect(state.cards).toHaveLength(4);
    expect(service.getSession(session.id).processedWordIds).toHaveLength(4);
    expect((await service.getDueCards(ratings.map((item) => item.wordId), null, now))).toEqual([]);
  });

  it('does not mark a review processed when persistence fails', async () => {
    const service = TestBed.inject(ReviewService);
    const repository = TestBed.inject(LocalStorageReviewRepository);
    const now = new Date('2026-12-13T10:00:00.000Z');
    const session = await service.startSession([1], null, now);
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });

    await expect(service.recordRating(session.id, 1, 'good', now)).rejects.toThrow(/could not be saved/);
    expect(service.getSession(session.id).processedWordIds).toEqual([]);
    write.mockRestore();

    const result = await service.recordRating(session.id, 1, 'good', now);
    expect(result.event.wordId).toBe(1);
    expect((await repository.loadState(null)).history).toHaveLength(1);
  });

  it('closes an in-memory session without changing persisted scheduler state', async () => {
    const service = TestBed.inject(ReviewService);
    const repository = TestBed.inject(LocalStorageReviewRepository);
    const now = new Date('2026-12-13T10:00:00.000Z');
    const session = await service.startSession([1], null, now);

    service.closeSession(session.id);

    expect(() => service.getSession(session.id)).toThrow(ReviewSessionError);
    expect((await repository.loadState(null)).cards).toHaveLength(1);
    expect((await repository.loadState(null)).history).toHaveLength(0);
  });

  it('reports statistics from eligible cards and local-day history', async () => {
    const service = TestBed.inject(ReviewService);
    const now = new Date('2026-12-13T10:00:00.000Z');
    const stats = await service.getStatistics([3, 5], null, now);

    expect(stats.eligibleCardCount).toBe(2);
    expect(stats.dueCardCount).toBe(2);
    expect(stats.reviewsToday).toBe(0);
    expect(stats.nextDueAt).toBe(now.toISOString());
  });
});
