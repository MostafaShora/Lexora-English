import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HttpReviewRepository } from './http-review.repository';
import { createEmptyReviewState } from '../../features/review/data/review-state.serializer';
import {
  ReviewCardRecord,
  ReviewEvent,
  ReviewState,
} from '../../features/review/models/review.model';

describe('HttpReviewRepository', () => {
  let repository: HttpReviewRepository;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        HttpReviewRepository,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    repository = TestBed.inject(HttpReviewRepository);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads a validated state without sending account ownership in the request', async () => {
    const loading = repository.loadState('account-1');
    const request = http.expectOne((entry) => entry.url === '/api/review');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('ownerId')).toBe(false);
    request.flush({ state: createEmptyReviewState(null), revision: 5 });

    const state = await loading;
    expect(state.ownerId).toBe('account-1');
  });

  it('requires explicit consent before sending a local migration', async () => {
    const state = createEmptyReviewState(null);
    await expect(repository.importLocalState(null, state, false)).rejects.toThrow(/explicit confirmation/);

    const migration = repository.importLocalState(null, state, true);
    const request = http.expectOne('/api/review/migration');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      state,
      expectedRevision: 0,
      migrationConfirmed: true,
    });
    request.flush({ state, revision: 0 });
    await expect(migration).resolves.toEqual(state);
  });

  it('submits the client result for server-side FSRS verification, without an owner ID', async () => {
    const state = reviewStateFixture();
    const saving = repository.recordReview('account-1', state.cards[0]!, state.history[0]!);
    const load = http.expectOne((entry) => entry.url === '/api/review');
    load.flush({ state: { ...state, history: [] }, revision: 2 });
    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    const request = http.expectOne('/api/review/21/reviews');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({
      rating: 'good',
      sessionId: 'session-21',
      expectedRevision: 2,
    });
    expect(request.request.body['ownerId']).toBeUndefined();
    request.flush({ state, revision: 3 });
    await expect(saving).resolves.toBeUndefined();
  });
});

function reviewStateFixture(): ReviewState {
  const timestamp = '2026-07-12T12:00:00.000Z';
  const card: ReviewCardRecord = {
    wordId: 21,
    card: {
      cardId: 21,
      stability: 1,
      stabilityFast: 1,
      difficulty: 4,
      state: 2,
      scheduleStatus: 'review',
      dueAt: timestamp,
      lastReviewAt: timestamp,
      reps: 1,
      lapses: 0,
      scheduledDays: 1,
      learningStep: 0,
    },
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  const event: ReviewEvent = {
    eventId: 'session-21:21',
    sessionId: 'session-21',
    wordId: 21,
    rating: 'good',
    reviewedAt: timestamp,
    previousDueAt: timestamp,
    nextDueAt: '2026-07-13T12:00:00.000Z',
    schedulerLog: {
      cardId: 21,
      stability: 1,
      stabilityFast: 1,
      difficulty: 4,
      dueAt: '2026-07-13T12:00:00.000Z',
      lastReviewAt: timestamp,
      reviewTime: timestamp,
      scheduleStatus: 'review',
      rating: 3,
      state: 2,
      scheduledDays: 1,
      learningStep: 0,
    },
  };
  return {
    ...createEmptyReviewState(null),
    cards: [card],
    history: [event],
  };
}
