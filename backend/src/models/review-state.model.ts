import { model, Schema, type Model } from 'mongoose';
import { REVIEW_SCHEDULER_CONFIG } from '../types/review.types.js';
import type {
  ReviewCardRecord,
  ReviewEvent,
  StoredReviewState,
} from '../types/review.types.js';

const cardSchema = new Schema<ReviewCardRecord>({
  wordId: { type: Number, required: true, min: 1 },
  card: {
    cardId: { type: Number, required: true, min: 1 },
    stability: { type: Number, required: true, min: 0 },
    stabilityFast: { type: Number, required: true, min: 0 },
    difficulty: { type: Number, required: true, min: 0 },
    state: { type: Number, required: true, enum: [0, 1, 2, 3] },
    scheduleStatus: { type: String, required: true, enum: ['new', 'learning', 'review'] },
    dueAt: { type: String, required: true },
    lastReviewAt: { type: String, default: null },
    reps: { type: Number, required: true, min: 0 },
    lapses: { type: Number, required: true, min: 0 },
    scheduledDays: { type: Number, required: true, min: 0 },
    learningStep: { type: Number, required: true, min: 0 },
  },
  createdAt: { type: String, required: true },
  updatedAt: { type: String, required: true },
}, { _id: false, strict: 'throw' });

const eventSchema = new Schema<ReviewEvent>({
  eventId: { type: String, required: true },
  sessionId: { type: String, required: true },
  wordId: { type: Number, required: true, min: 1 },
  rating: { type: String, required: true, enum: ['again', 'hard', 'good', 'easy'] },
  reviewedAt: { type: String, required: true },
  previousDueAt: { type: String, required: true },
  nextDueAt: { type: String, required: true },
  schedulerLog: {
    cardId: { type: Number, required: true, min: 1 },
    stability: { type: Number, required: true, min: 0 },
    stabilityFast: { type: Number, required: true, min: 0 },
    difficulty: { type: Number, required: true, min: 0 },
    dueAt: { type: String, required: true },
    lastReviewAt: { type: String, default: null },
    reviewTime: { type: String, required: true },
    scheduleStatus: { type: String, required: true, enum: ['new', 'learning', 'review'] },
    rating: { type: Number, required: true, enum: [1, 2, 3, 4] },
    state: { type: Number, required: true, enum: [0, 1, 2, 3] },
    scheduledDays: { type: Number, required: true, min: 0 },
    learningStep: { type: Number, required: true, min: 0 },
  },
}, { _id: false, strict: 'throw' });

const schedulerConfigSchema = new Schema({
  packageVersion: { type: String, required: true, enum: [REVIEW_SCHEDULER_CONFIG.packageVersion] },
  modelVersion: { type: String, required: true, enum: [REVIEW_SCHEDULER_CONFIG.modelVersion] },
  configVersion: { type: Number, required: true, enum: [REVIEW_SCHEDULER_CONFIG.configVersion] },
  desiredRetention: { type: Number, required: true, enum: [REVIEW_SCHEDULER_CONFIG.desiredRetention] },
  enableFuzz: {
    type: Boolean,
    required: true,
    validate: (value: boolean) => value === REVIEW_SCHEDULER_CONFIG.enableFuzz,
  },
  enableShortTerm: {
    type: Boolean,
    required: true,
    validate: (value: boolean) => value === REVIEW_SCHEDULER_CONFIG.enableShortTerm,
  },
}, { _id: false, strict: 'throw' });

const reviewStateSchema = new Schema<StoredReviewState>({
  ownerId: { type: String, required: true, immutable: true, trim: true, maxlength: 200 },
  schemaVersion: { type: Number, required: true, enum: [1] },
  schedulerConfig: { type: schedulerConfigSchema, required: true },
  cards: { type: [cardSchema], required: true, default: [] },
  history: { type: [eventSchema], required: true, default: [] },
  revision: {
    type: Number,
    required: true,
    min: 0,
    default: 0,
    validate: Number.isSafeInteger,
  },
}, {
  timestamps: true,
  versionKey: false,
  strict: 'throw',
});

reviewStateSchema.index({ ownerId: 1 }, { unique: true, name: 'review_state_owner_unique' });

export const ReviewStateModel: Model<StoredReviewState> =
  model<StoredReviewState>('ReviewState', reviewStateSchema);
