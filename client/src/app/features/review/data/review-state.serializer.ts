import { State } from 'ts-fsrs';
import {
  REVIEW_SCHEDULER_CONFIG,
  ReviewEvent,
  ReviewOwnerId,
  ReviewRating,
  ReviewState,
  ReviewSchedulerCard,
  ReviewSchedulerLog,
  SerializedReviewCard,
  SerializedReviewLog,
} from '../models/review.model';

export class ReviewDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReviewDataError';
  }
}

export function createEmptyReviewState(ownerId: ReviewOwnerId): ReviewState {
  return {
    schemaVersion: 1,
    ownerId,
    schedulerConfig: REVIEW_SCHEDULER_CONFIG,
    cards: [],
    history: [],
  };
}

export function serializeReviewState(state: ReviewState): string {
  const json = JSON.stringify(state);
  deserializeReviewState(json, state.ownerId);
  return json;
}

export function deserializeReviewState(raw: string, ownerId: ReviewOwnerId): ReviewState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new ReviewDataError('Stored review data is not valid JSON.');
  }

  if (!isRecord(parsed)) throw new ReviewDataError('Stored review data must be an object.');
  if (parsed['schemaVersion'] !== 1) {
    throw new ReviewDataError(`Unsupported review data schema version: ${String(parsed['schemaVersion'])}.`);
  }
  if (parsed['ownerId'] !== ownerId) {
    throw new ReviewDataError('Stored review data belongs to a different owner.');
  }
  validateSchedulerConfig(parsed['schedulerConfig']);
  if (!Array.isArray(parsed['cards']) || !Array.isArray(parsed['history'])) {
    throw new ReviewDataError('Stored review cards and history must be arrays.');
  }

  const cards = parsed['cards'].map(deserializeCardRecord);
  const history = parsed['history'].map(deserializeReviewEvent);
  ensureUnique(cards.map((card) => card.wordId), 'word card');
  ensureUnique(history.map((event) => event.eventId), 'review event');
  return {
    schemaVersion: 1,
    ownerId,
    schedulerConfig: REVIEW_SCHEDULER_CONFIG,
    cards,
    history,
  };
}

export function serializeSchedulerCard(card: ReviewSchedulerCard): SerializedReviewCard {
  return {
    ...card,
    dueAt: card.dueAt.toISOString(),
    lastReviewAt: card.lastReviewAt?.toISOString() ?? null,
  };
}

export function restoreSchedulerCard(card: SerializedReviewCard): ReviewSchedulerCard {
  return {
    ...card,
    dueAt: new Date(card.dueAt),
    lastReviewAt: card.lastReviewAt === null ? null : new Date(card.lastReviewAt),
  };
}

export function serializeSchedulerLog(log: ReviewSchedulerLog): SerializedReviewLog {
  return {
    ...log,
    dueAt: log.dueAt.toISOString(),
    lastReviewAt: log.lastReviewAt?.toISOString() ?? null,
    reviewTime: log.reviewTime.toISOString(),
  };
}

function deserializeCardRecord(value: unknown): ReviewState['cards'][number] {
  if (!isRecord(value)) throw new ReviewDataError('A stored review card is malformed.');
  const wordId = positiveInteger(value['wordId'], 'review word ID');
  const card = deserializeSchedulerCard(value['card']);
  if (card.cardId !== wordId) throw new ReviewDataError('Review card ID does not match its word ID.');
  return {
    wordId,
    card,
    createdAt: isoDate(value['createdAt'], 'card creation date'),
    updatedAt: isoDate(value['updatedAt'], 'card update date'),
  };
}

function deserializeSchedulerCard(value: unknown): SerializedReviewCard {
  if (!isRecord(value)) throw new ReviewDataError('A scheduler card is malformed.');
  const cardId = value['cardId'];
  if (!(typeof cardId === 'string' || (typeof cardId === 'number' && Number.isInteger(cardId)))) {
    throw new ReviewDataError('A scheduler card has an invalid ID.');
  }
  const state = value['state'];
  if (![State.New, State.Learning, State.Review, State.Relearning].includes(state as State)) {
    throw new ReviewDataError('A scheduler card has an unsupported state.');
  }
  const scheduleStatus = value['scheduleStatus'];
  if (scheduleStatus !== 'new' && scheduleStatus !== 'learning' && scheduleStatus !== 'review') {
    throw new ReviewDataError('A scheduler card has an unsupported schedule status.');
  }
  const lastReviewAt = value['lastReviewAt'];
  if (lastReviewAt !== null) isoDate(lastReviewAt, 'last review date');

  return {
    cardId,
    stability: nonNegativeNumber(value['stability'], 'card stability'),
    stabilityFast: nonNegativeNumber(value['stabilityFast'], 'card fast stability'),
    difficulty: nonNegativeNumber(value['difficulty'], 'card difficulty'),
    state: state as ReviewSchedulerCard['state'],
    scheduleStatus,
    dueAt: isoDate(value['dueAt'], 'card due date'),
    lastReviewAt: lastReviewAt as string | null,
    reps: nonNegativeInteger(value['reps'], 'card repetition count'),
    lapses: nonNegativeInteger(value['lapses'], 'card lapse count'),
    scheduledDays: nonNegativeNumber(value['scheduledDays'], 'scheduled days'),
    learningStep: nonNegativeInteger(value['learningStep'], 'learning step'),
  };
}

function deserializeReviewEvent(value: unknown): ReviewEvent {
  if (!isRecord(value)) throw new ReviewDataError('A stored review event is malformed.');
  const rating = value['rating'];
  if (rating !== 'again' && rating !== 'hard' && rating !== 'good' && rating !== 'easy') {
    throw new ReviewDataError('A stored review event has an unsupported rating.');
  }
  const log = deserializeSchedulerLog(value['schedulerLog']);
  const event: ReviewEvent = {
    eventId: nonEmptyString(value['eventId'], 'review event ID'),
    sessionId: nonEmptyString(value['sessionId'], 'review session ID'),
    wordId: positiveInteger(value['wordId'], 'review word ID'),
    rating: rating as ReviewRating,
    reviewedAt: isoDate(value['reviewedAt'], 'review date'),
    previousDueAt: isoDate(value['previousDueAt'], 'previous due date'),
    nextDueAt: isoDate(value['nextDueAt'], 'next due date'),
    schedulerLog: log,
  };
  if (log.cardId !== event.wordId || log.rating !== ratingToSchedulerValue(rating)) {
    throw new ReviewDataError('A review event does not match its scheduler log.');
  }
  return event;
}

function deserializeSchedulerLog(value: unknown): SerializedReviewLog {
  if (!isRecord(value)) throw new ReviewDataError('A scheduler review log is malformed.');
  const rating = value['rating'];
  if (rating !== 1 && rating !== 2 && rating !== 3 && rating !== 4) {
    throw new ReviewDataError('A scheduler review log has an unsupported rating.');
  }
  const state = value['state'];
  if (![State.New, State.Learning, State.Review, State.Relearning].includes(state as State)) {
    throw new ReviewDataError('A scheduler review log has an unsupported state.');
  }
  const scheduleStatus = value['scheduleStatus'];
  if (scheduleStatus !== 'new' && scheduleStatus !== 'learning' && scheduleStatus !== 'review') {
    throw new ReviewDataError('A scheduler review log has an unsupported schedule status.');
  }
  const lastReviewAt = value['lastReviewAt'];
  if (lastReviewAt !== null) isoDate(lastReviewAt, 'previous review date');
  const cardId = value['cardId'];
  if (!(typeof cardId === 'string' || (typeof cardId === 'number' && Number.isInteger(cardId)))) {
    throw new ReviewDataError('A scheduler review log has an invalid card ID.');
  }
  return {
    cardId,
    stability: nonNegativeNumber(value['stability'], 'review stability'),
    stabilityFast: nonNegativeNumber(value['stabilityFast'], 'review fast stability'),
    difficulty: nonNegativeNumber(value['difficulty'], 'review difficulty'),
    dueAt: isoDate(value['dueAt'], 'review log due date'),
    lastReviewAt: lastReviewAt as string | null,
    reviewTime: isoDate(value['reviewTime'], 'scheduler review date'),
    scheduleStatus,
    rating,
    state: state as ReviewSchedulerLog['state'],
    scheduledDays: nonNegativeNumber(value['scheduledDays'], 'review scheduled days'),
    learningStep: nonNegativeInteger(value['learningStep'], 'review learning step'),
  };
}

function validateSchedulerConfig(value: unknown): void {
  if (!isRecord(value)) throw new ReviewDataError('Stored scheduler configuration is malformed.');
  for (const [key, expected] of Object.entries(REVIEW_SCHEDULER_CONFIG)) {
    if (value[key] !== expected) {
      throw new ReviewDataError(`Unsupported scheduler configuration value for "${key}".`);
    }
  }
}

function ratingToSchedulerValue(rating: ReviewRating): number {
  return rating === 'again' ? 1 : rating === 'hard' ? 2 : rating === 'good' ? 3 : 4;
}

function ensureUnique<T>(values: T[], label: string): void {
  if (new Set(values).size !== values.length) throw new ReviewDataError(`Duplicate ${label} found.`);
}

function positiveInteger(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new ReviewDataError(`Invalid ${label}.`);
  }
  return value;
}

function nonNegativeInteger(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new ReviewDataError(`Invalid ${label}.`);
  }
  return value;
}

function nonNegativeNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new ReviewDataError(`Invalid ${label}.`);
  }
  return value;
}

function nonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new ReviewDataError(`Invalid ${label}.`);
  return value;
}

function isoDate(value: unknown, label: string): string {
  if (typeof value !== 'string') throw new ReviewDataError(`Invalid ${label}.`);
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) {
    throw new ReviewDataError(`Invalid ${label}.`);
  }
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
