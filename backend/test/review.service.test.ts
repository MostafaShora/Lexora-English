import assert from 'node:assert/strict';
import test from 'node:test';
import { ReviewPersistenceService, type ReviewEligibilityRepository } from '../src/services/review.service.js';
import { ReviewScheduler } from '../src/services/review-scheduler.service.js';
import {
  ReviewConflictError,
  ReviewDataIntegrityError,
  ReviewNotFoundError,
  ReviewValidationError,
  REVIEW_SCHEDULER_CONFIG,
  type ReviewCardRecord,
  type ReviewRepository,
  type ReviewRating,
  type ReviewStatePayload,
  type StoredReviewState,
} from '../src/types/review.types.js';

class MemoryReviewRepository implements ReviewRepository {
  readonly states = new Map<string, StoredReviewState>();
  failReads = false;

  async findByOwner(ownerId: string): Promise<StoredReviewState | null> {
    if (this.failReads) throw new Error('injected read failure');
    const stored = this.states.get(ownerId);
    return stored ? structuredClone(stored) : null;
  }

  async createForOwner(ownerId: string, state: ReviewStatePayload): Promise<StoredReviewState> {
    if (this.states.has(ownerId)) {
      const error = new Error('duplicate owner');
      Object.assign(error, { code: 11000 });
      throw error;
    }
    const stored: StoredReviewState = {
      ...structuredClone(state),
      ownerId,
      revision: 0,
    };
    this.states.set(ownerId, stored);
    return structuredClone(stored);
  }

  async replaceIfRevisionMatches(
    ownerId: string,
    expectedRevision: number,
    state: ReviewStatePayload,
  ): Promise<StoredReviewState | null> {
    const current = this.states.get(ownerId);
    if (!current || current.revision !== expectedRevision) return null;
    const updated: StoredReviewState = {
      ...structuredClone(state),
      ownerId,
      revision: expectedRevision + 1,
    };
    this.states.set(ownerId, updated);
    return structuredClone(updated);
  }
}

class MemoryEligibilityRepository implements ReviewEligibilityRepository {
  readonly learned = new Map<string, number[]>();

  async getLearnedWordIds(ownerId: string): Promise<readonly number[]> {
    return [...(this.learned.get(ownerId) ?? [])];
  }
}

function setup(): {
  repository: MemoryReviewRepository;
  eligibility: MemoryEligibilityRepository;
  service: ReviewPersistenceService;
} {
  const repository = new MemoryReviewRepository();
  const eligibility = new MemoryEligibilityRepository();
  return {
    repository,
    eligibility,
    service: new ReviewPersistenceService(repository, eligibility),
  };
}

test('creates immediately due cards from server-owned learned IDs without fake history', async () => {
  const { eligibility, service } = setup();
  const now = new Date('2026-07-12T12:00:00.000Z');
  eligibility.learned.set('owner-a', [4, 8]);

  const snapshot = await service.loadState('owner-a', now);
  assert.deepEqual(snapshot.state.cards.map((record) => record.wordId).sort(), [4, 8]);
  assert.ok(snapshot.state.cards.every((record) => record.card.dueAt === now.toISOString()));
  assert.deepEqual(snapshot.state.history, []);
  assert.equal(snapshot.revision, 0);
});

test('isolates owners and selects only currently learned due cards', async () => {
  const { eligibility, service } = setup();
  const now = new Date('2026-07-12T12:00:00.000Z');
  eligibility.learned.set('owner-a', [4, 8]);
  eligibility.learned.set('owner-b', [12]);

  assert.deepEqual((await service.getDueCards('owner-a', now)).map((card) => card.wordId), [4, 8]);
  assert.deepEqual((await service.getDueCards('owner-b', now)).map((card) => card.wordId), [12]);

  eligibility.learned.set('owner-a', [8]);
  assert.deepEqual((await service.getDueCards('owner-a', now)).map((card) => card.wordId), [8]);
  assert.equal((await service.loadState('owner-a', now)).state.cards.length, 2);
});

test('computes and persists each FSRS rating exactly once with optimistic revisions', async () => {
  const { eligibility, service } = setup();
  const now = new Date('2026-07-12T12:00:00.000Z');
  const ratings: ReviewRating[] = ['again', 'hard', 'good', 'easy'];
  eligibility.learned.set('owner-a', [1, 2, 3, 4]);

  for (const [index, rating] of ratings.entries()) {
    const snapshot = await service.loadState('owner-a', now);
    const current = snapshot.state.cards.find((record) => record.wordId === index + 1)!;
    const expectedResult = await expectedReview(current, rating, `session-${index}`, now);

    const updated = await service.recordReview(
      'owner-a',
      index + 1,
      rating,
      `session-${index}`,
      now,
      snapshot.revision,
      expectedResult,
    );

    assert.equal(updated.state.history[updated.state.history.length - 1]?.rating, rating);
    assert.equal(updated.state.cards.find((card) => card.wordId === index + 1)?.card.dueAt, expectedResult.card.card.dueAt);
    assert.equal(updated.revision, snapshot.revision + 1);
    assert.equal((await service.getDueCards('owner-a', now)).length, 3 - index);

    const retried = await service.recordReview(
      'owner-a',
      index + 1,
      rating,
      `session-${index}`,
      now,
      snapshot.revision,
      expectedResult,
    );
    assert.equal(retried.revision, updated.revision);
    assert.equal(retried.state.history.length, index + 1);
  }
});

test('rejects non-learned words, stale schedules, and mismatched FSRS output', async () => {
  const { eligibility, service } = setup();
  const now = new Date('2026-07-12T12:00:00.000Z');
  eligibility.learned.set('owner-a', [5]);
  const initial = await service.loadState('owner-a', now);
  const card = initial.state.cards[0]!;
  const expectedResult = await expectedReview(card, 'good', 'review-session', now);

  await assert.rejects(
    service.recordReview('owner-a', 6, 'good', 'review-session', now, initial.revision, expectedResult),
    ReviewNotFoundError,
  );
  await assert.rejects(
    service.recordReview(
      'owner-a',
      5,
      'good',
      'review-session',
      now,
      initial.revision + 1,
      expectedResult,
    ),
    ReviewConflictError,
  );
  await assert.rejects(
    service.recordReview(
      'owner-a',
      5,
      'again',
      'review-session',
      now,
      initial.revision,
      expectedResult,
    ),
    ReviewConflictError,
  );
});

test('rejects duplicate IDs from the trusted eligibility source and preserves storage errors', async () => {
  const { eligibility, repository, service } = setup();
  eligibility.learned.set('owner-a', [3, 3]);
  await assert.rejects(
    service.loadState('owner-a'),
    ReviewValidationError,
  );

  eligibility.learned.set('owner-a', [3]);
  repository.failReads = true;
  await assert.rejects(service.loadState('owner-a'), /injected read failure/);
});

test('reports corrupted stored review data instead of replacing it with an empty state', async () => {
  const { eligibility, repository, service } = setup();
  eligibility.learned.set('owner-a', []);
  const valid = await service.loadState('owner-a');
  repository.states.set('owner-a', {
    ...valid.state,
    schedulerConfig: { ...REVIEW_SCHEDULER_CONFIG, packageVersion: 'unsupported' },
    ownerId: 'owner-a',
    revision: 0,
  });

  await assert.rejects(service.loadState('owner-a'), ReviewDataIntegrityError);
});

test('requires learned ownership for migration and never overwrites an existing account state', async () => {
  const { eligibility, service } = setup();
  const now = new Date('2026-07-12T12:00:00.000Z');
  eligibility.learned.set('owner-a', [9]);
  const learnedState = (await service.loadState('owner-a', now)).state;
  await assert.rejects(
    service.importLocalState('owner-a', emptyStateWithCard(10, now)),
    ReviewValidationError,
  );

  const { eligibility: secondEligibility, service: secondService } = setup();
  secondEligibility.learned.set('owner-b', [9]);
  const imported = await secondService.importLocalState('owner-b', learnedState);
  assert.equal(imported.state.cards[0]?.wordId, 9);
  await assert.rejects(
    secondService.importLocalState('owner-b', {
      ...learnedState,
      cards: [],
    }),
    ReviewConflictError,
  );
});

test('concurrent retries create one review event and one state revision', async () => {
  const { eligibility, service } = setup();
  const now = new Date('2026-07-12T12:00:00.000Z');
  eligibility.learned.set('owner-a', [11]);
  const initial = await service.loadState('owner-a', now);
  const expectedResult = await expectedReview(initial.state.cards[0]!, 'good', 'same-session', now);

  const results = await Promise.all([
    service.recordReview('owner-a', 11, 'good', 'same-session', now, initial.revision, expectedResult),
    service.recordReview('owner-a', 11, 'good', 'same-session', now, initial.revision, expectedResult),
  ]);
  assert.equal(results[0].revision, 1);
  assert.equal(results[1].revision, 1);
  assert.equal(results[1].state.history.length, 1);
});

async function expectedReview(
  current: ReviewCardRecord,
  rating: ReviewRating,
  sessionId: string,
  now: Date,
): Promise<{ card: ReviewCardRecord; event: NonNullable<ReviewStatePayload['history'][number]> }> {
  const scheduler = new ReviewScheduler();
  const result = await scheduler.review(current.card, rating, now);
  const card: ReviewCardRecord = {
    wordId: current.wordId,
    card: result.card,
    createdAt: current.createdAt,
    updatedAt: now.toISOString(),
  };
  const event = {
    eventId: `${sessionId}:${current.wordId}`,
    sessionId,
    wordId: current.wordId,
    rating,
    reviewedAt: now.toISOString(),
    previousDueAt: current.card.dueAt,
    nextDueAt: result.card.dueAt,
    schedulerLog: result.log,
  };
  return { card, event };
}

function emptyStateWithCard(wordId: number, now: Date): ReviewStatePayload {
  const timestamp = now.toISOString();
  return {
    schemaVersion: 1,
    ownerId: null,
    schedulerConfig: REVIEW_SCHEDULER_CONFIG,
    cards: [{
      wordId,
      card: {
        cardId: wordId,
        stability: 0,
        stabilityFast: 0,
        difficulty: 0,
        state: 0,
        scheduleStatus: 'new',
        dueAt: timestamp,
        lastReviewAt: null,
        reps: 0,
        lapses: 0,
        scheduledDays: 0,
        learningStep: 0,
      },
      createdAt: timestamp,
      updatedAt: timestamp,
    }],
    history: [],
  };
}
