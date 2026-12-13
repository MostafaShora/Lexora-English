import { TestBed } from '@angular/core/testing';
import { ReviewSchedulerService } from './review-scheduler.service';
import { LocalStorageReviewRepository } from './review-storage.repository';
import { ReviewPersistenceError, REVIEW_REPOSITORY } from './review-repository';
import { serializeSchedulerCard } from '../../features/review/data/review-state.serializer';

describe('LocalStorageReviewRepository', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      providers: [
        LocalStorageReviewRepository,
        ReviewSchedulerService,
        { provide: REVIEW_REPOSITORY, useExisting: LocalStorageReviewRepository },
      ],
    }).compileComponents();
  });

  it('persists cards independently for separate owners and avoids duplicates', async () => {
    const repository = TestBed.inject(LocalStorageReviewRepository);
    const scheduler = TestBed.inject(ReviewSchedulerService);
    const now = new Date('2026-12-13T10:00:00.000Z');
    const card = await scheduler.createCard(7, now);
    const record = {
      wordId: 7,
      card: serializeSchedulerCard(card),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    await repository.saveSchedulerCard('learner-a', record);
    await repository.saveSchedulerCard('learner-a', { ...record, updatedAt: '2026-12-13T10:01:00.000Z' });
    await repository.saveSchedulerCard('learner-b', record);

    expect((await repository.loadState('learner-a')).cards).toHaveLength(1);
    expect((await repository.loadState('learner-b')).cards).toHaveLength(1);
    expect((await repository.loadState('learner-a')).cards[0].createdAt).toBe(now.toISOString());
  });

  it('does not silently discard corrupted data', async () => {
    localStorage.setItem('lexora-review-state:anonymous', '{broken');
    const repository = TestBed.inject(LocalStorageReviewRepository);

    await expect(repository.loadState(null)).rejects.toThrow(/valid JSON/);
    expect(localStorage.getItem('lexora-review-state:anonymous')).toBe('{broken');
  });

  it('reports write failures and leaves the previous persisted state intact', async () => {
    const repository = TestBed.inject(LocalStorageReviewRepository);
    const scheduler = TestBed.inject(ReviewSchedulerService);
    const now = new Date('2026-12-13T10:00:00.000Z');
    const card = await scheduler.createCard(9, now);
    const record = {
      wordId: 9,
      card: serializeSchedulerCard(card),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });

    await expect(repository.saveSchedulerCard(null, record)).rejects.toBeInstanceOf(ReviewPersistenceError);
    write.mockRestore();
    expect((await repository.loadState(null)).cards).toEqual([]);
  });
});
