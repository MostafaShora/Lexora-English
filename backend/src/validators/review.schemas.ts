import { z } from 'zod';
import { REVIEW_SCHEDULER_CONFIG } from '../types/review.types.js';

export const IsoDateSchema = z.string().refine((value) => {
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString() === value;
}, 'Expected a canonical ISO date string.');

const positiveInt = z.number().int().positive();
const nonNegativeInt = z.number().int().nonnegative();
const nonNegativeNumber = z.number().finite().nonnegative();
const rating = z.enum(['again', 'hard', 'good', 'easy']);
const scheduleStatus = z.enum(['new', 'learning', 'review']);
const schedulerState = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);

export const SchedulerCardSchema = z.object({
  cardId: positiveInt,
  stability: nonNegativeNumber,
  stabilityFast: nonNegativeNumber,
  difficulty: nonNegativeNumber,
  state: schedulerState,
  scheduleStatus,
  dueAt: IsoDateSchema,
  lastReviewAt: IsoDateSchema.nullable(),
  reps: nonNegativeInt,
  lapses: nonNegativeInt,
  scheduledDays: nonNegativeNumber,
  learningStep: nonNegativeInt,
}).strict();

export const SchedulerLogSchema = z.object({
  cardId: positiveInt,
  stability: nonNegativeNumber,
  stabilityFast: nonNegativeNumber,
  difficulty: nonNegativeNumber,
  dueAt: IsoDateSchema,
  lastReviewAt: IsoDateSchema.nullable(),
  reviewTime: IsoDateSchema,
  scheduleStatus,
  rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  state: schedulerState,
  scheduledDays: nonNegativeNumber,
  learningStep: nonNegativeInt,
}).strict();

export const ReviewCardRecordSchema = z.object({
  wordId: positiveInt,
  card: SchedulerCardSchema,
  createdAt: IsoDateSchema,
  updatedAt: IsoDateSchema,
}).strict().refine((record) => record.wordId === record.card.cardId, {
  message: 'Scheduler card ID must match its vocabulary word ID.',
});

export const ReviewEventSchema = z.object({
  eventId: z.string().min(1).max(200),
  sessionId: z.string().min(1).max(200),
  wordId: positiveInt,
  rating,
  reviewedAt: IsoDateSchema,
  previousDueAt: IsoDateSchema,
  nextDueAt: IsoDateSchema,
  schedulerLog: SchedulerLogSchema,
}).strict().refine((event) => (
  event.schedulerLog.cardId === event.wordId
  && event.schedulerLog.rating === ratingToSchedulerValue(event.rating)
  && event.eventId === `${event.sessionId}:${event.wordId}`
), {
  message: 'Review event does not match its scheduler log or session identity.',
});

export const ReviewStatePayloadSchema = z.object({
  schemaVersion: z.literal(1),
  ownerId: z.null(),
  schedulerConfig: z.object({
    packageVersion: z.literal(REVIEW_SCHEDULER_CONFIG.packageVersion),
    modelVersion: z.literal(REVIEW_SCHEDULER_CONFIG.modelVersion),
    configVersion: z.literal(REVIEW_SCHEDULER_CONFIG.configVersion),
    desiredRetention: z.literal(REVIEW_SCHEDULER_CONFIG.desiredRetention),
    enableFuzz: z.literal(REVIEW_SCHEDULER_CONFIG.enableFuzz),
    enableShortTerm: z.literal(REVIEW_SCHEDULER_CONFIG.enableShortTerm),
  }).strict(),
  cards: z.array(ReviewCardRecordSchema),
  history: z.array(ReviewEventSchema),
}).strict().superRefine((state, context) => {
  const cardWordIds = state.cards.map((card) => card.wordId);
  const eventIds = state.history.map((event) => event.eventId);
  const sessionWordPairs = state.history.map((event) => `${event.sessionId}\u0000${event.wordId}`);
  ensureUnique(cardWordIds, 'A word may have only one scheduler card.', context);
  ensureUnique(eventIds, 'Review event IDs must be unique.', context);
  ensureUnique(sessionWordPairs, 'A word may be reviewed only once per session.', context);
  const cardWordIdSet = new Set(cardWordIds);
  if (state.history.some((event) => !cardWordIdSet.has(event.wordId))) {
    context.addIssue({
      code: 'custom',
      message: 'Review history must reference an existing scheduler card.',
    });
  }
});

export const MigrationRequestSchema = z.object({
  state: ReviewStatePayloadSchema,
  expectedRevision: z.literal(0),
  migrationConfirmed: z.literal(true),
}).strict();

export const SubmitRatingRequestSchema = z.object({
  rating,
  sessionId: z.string().min(1).max(200),
  reviewedAt: IsoDateSchema,
  expectedRevision: nonNegativeInt,
  expectedResult: z.object({
    card: ReviewCardRecordSchema,
    event: ReviewEventSchema,
  }).strict(),
}).strict();

export const OwnerIdSchema = z.string().trim().min(1).max(200);
export const WordIdsSchema = z.array(positiveInt);

function ratingToSchedulerValue(value: 'again' | 'hard' | 'good' | 'easy'): number {
  return value === 'again' ? 1 : value === 'hard' ? 2 : value === 'good' ? 3 : 4;
}

function ensureUnique<T>(
  values: T[],
  message: string,
  context: z.RefinementCtx,
): void {
  if (new Set(values).size !== values.length) {
    context.addIssue({ code: 'custom', message });
  }
}
