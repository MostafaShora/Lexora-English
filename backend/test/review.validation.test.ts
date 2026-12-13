import assert from 'node:assert/strict';
import test from 'node:test';
import { ReviewStatePayloadSchema } from '../src/validators/review.schemas.js';
import { ReviewStateModel } from '../src/models/review-state.model.js';
import { REVIEW_SCHEDULER_CONFIG, type ReviewStatePayload } from '../src/types/review.types.js';

function validState(): ReviewStatePayload {
  const timestamp = '2026-07-12T12:00:00.000Z';
  return {
    schemaVersion: 1,
    ownerId: null,
    schedulerConfig: REVIEW_SCHEDULER_CONFIG,
    cards: [{
      wordId: 7,
      card: {
        cardId: 7,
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

test('accepts a supported, versioned review payload', () => {
  assert.deepEqual(ReviewStatePayloadSchema.parse(validState()), validState());
});

test('rejects unsupported scheduler versions and user-supplied ownership', () => {
  const unsupported = {
    ...validState(),
    schedulerConfig: { ...REVIEW_SCHEDULER_CONFIG, packageVersion: '6.0.0' },
  };
  assert.equal(ReviewStatePayloadSchema.safeParse(unsupported).success, false);

  const claimedOwner = { ...validState(), ownerId: 'another-account' };
  assert.equal(ReviewStatePayloadSchema.safeParse(claimedOwner).success, false);
});

test('rejects malformed ISO dates, duplicate word cards, and scheduler ID mismatches', () => {
  const invalidDate = validState();
  invalidDate.cards[0]!.createdAt = 'July 12, 2026';
  assert.equal(ReviewStatePayloadSchema.safeParse(invalidDate).success, false);

  const duplicateCards = validState();
  duplicateCards.cards.push(duplicateCards.cards[0]!);
  assert.equal(ReviewStatePayloadSchema.safeParse(duplicateCards).success, false);

  const mismatched = validState();
  mismatched.cards[0]!.card.cardId = 8;
  assert.equal(ReviewStatePayloadSchema.safeParse(mismatched).success, false);
});

test('enforces a unique MongoDB review-state owner index', () => {
  const ownerIndex = ReviewStateModel.schema.indexes().find(([fields, options]) => (
    fields['ownerId'] === 1 && options.unique === true
  ));
  assert.ok(ownerIndex);
});
