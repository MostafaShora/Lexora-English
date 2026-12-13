import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express, { type RequestHandler } from 'express';
import { ReviewPersistenceService, type ReviewEligibilityRepository } from '../src/services/review.service.js';
import { createReviewRouter } from '../src/routes/review.routes.js';
import { ReviewConflictError, type ReviewRepository, type ReviewStatePayload, type StoredReviewState } from '../src/types/review.types.js';

class TestRepository implements ReviewRepository {
  private readonly states = new Map<string, StoredReviewState>();

  async findByOwner(ownerId: string): Promise<StoredReviewState | null> {
    const state = this.states.get(ownerId);
    return state ? structuredClone(state) : null;
  }

  async createForOwner(ownerId: string, state: ReviewStatePayload): Promise<StoredReviewState> {
    if (this.states.has(ownerId)) throw new ReviewConflictError('State exists.');
    const stored = { ...structuredClone(state), ownerId, revision: 0 };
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
    const updated = { ...structuredClone(state), ownerId, revision: expectedRevision + 1 };
    this.states.set(ownerId, updated);
    return structuredClone(updated);
  }
}

class TestEligibility implements ReviewEligibilityRepository {
  async getLearnedWordIds(ownerId: string): Promise<readonly number[]> {
    return ownerId === 'owner-a' ? [3] : [8];
  }
}

test('derives state ownership from authenticated middleware, not request parameters', async () => {
  const service = new ReviewPersistenceService(new TestRepository(), new TestEligibility());
  const authenticate: RequestHandler = (request, _response, next) => {
    request.authenticatedUser = { id: request.header('x-test-user') ?? 'owner-a' };
    next();
  };
  const app = express();
  app.use('/api/review', createReviewRouter(authenticate, service));

  await withServer(app, async (baseUrl) => {
    const ownerA = await fetch(`${baseUrl}/api/review?ownerId=owner-b`);
    assert.deepEqual(readWordIds(await ownerA.json()), [3]);

    const ownerB = await fetch(`${baseUrl}/api/review?ownerId=owner-a`, {
      headers: { 'x-test-user': 'owner-b' },
    });
    assert.deepEqual(readWordIds(await ownerB.json()), [8]);
  });
});

test('returns unauthorized when the injected authentication middleware supplies no identity', async () => {
  const service = new ReviewPersistenceService(new TestRepository(), new TestEligibility());
  const passThrough: RequestHandler = (_request, _response, next) => next();
  const app = express();
  app.use('/api/review', createReviewRouter(passThrough, service));

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/review`);
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'Authentication is required.' });
  });
});

test('requires explicit migration confirmation and rejects account identity in the request payload', async () => {
  const service = new ReviewPersistenceService(new TestRepository(), new TestEligibility());
  const authenticate: RequestHandler = (request, _response, next) => {
    request.authenticatedUser = { id: 'owner-a' };
    next();
  };
  const app = express();
  app.use('/api/review', createReviewRouter(authenticate, service));

  await withServer(app, async (baseUrl) => {
    const state = {
      schemaVersion: 1,
      ownerId: null,
      schedulerConfig: {
        packageVersion: '6.0.1',
        modelVersion: 'FSRS-7',
        configVersion: 1,
        desiredRetention: 0.9,
        enableFuzz: false,
        enableShortTerm: true,
      },
      cards: [],
      history: [],
    };
    const notConfirmed = await fetch(`${baseUrl}/api/review/migration`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ state, expectedRevision: 0, migrationConfirmed: false }),
    });
    assert.equal(notConfirmed.status, 400);

    const forged = await fetch(`${baseUrl}/api/review/migration`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        state: { ...state, ownerId: 'owner-b' },
        expectedRevision: 0,
        migrationConfirmed: true,
      }),
    });
    assert.equal(forged.status, 400);
  });
});

async function withServer(
  app: express.Express,
  operation: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port.');
  try {
    await operation(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

function readWordIds(value: unknown): number[] {
  if (
    typeof value !== 'object'
    || value === null
    || !('state' in value)
    || typeof value.state !== 'object'
    || value.state === null
    || !('cards' in value.state)
    || !Array.isArray(value.state.cards)
    || !value.state.cards.every((card) => (
      typeof card === 'object'
      && card !== null
      && 'wordId' in card
      && typeof card.wordId === 'number'
    ))
  ) {
    throw new Error('Review route returned an invalid state fixture.');
  }
  return value.state.cards.map((card) => card.wordId);
}
