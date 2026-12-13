export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';
export type SchedulerState = 0 | 1 | 2 | 3;
export type ScheduleStatus = 'new' | 'learning' | 'review';

export interface SchedulerConfig {
  packageVersion: string;
  modelVersion: string;
  configVersion: number;
  desiredRetention: number;
  enableFuzz: boolean;
  enableShortTerm: boolean;
}

export const REVIEW_SCHEDULER_CONFIG = {
  packageVersion: '6.0.1',
  modelVersion: 'FSRS-7',
  configVersion: 1,
  desiredRetention: 0.9,
  enableFuzz: false,
  enableShortTerm: true,
} as const;

export interface SchedulerCard {
  cardId: number;
  stability: number;
  stabilityFast: number;
  difficulty: number;
  state: SchedulerState;
  scheduleStatus: ScheduleStatus;
  dueAt: string;
  lastReviewAt: string | null;
  reps: number;
  lapses: number;
  scheduledDays: number;
  learningStep: number;
}

export interface SchedulerLog {
  cardId: number;
  stability: number;
  stabilityFast: number;
  difficulty: number;
  dueAt: string;
  lastReviewAt: string | null;
  reviewTime: string;
  scheduleStatus: ScheduleStatus;
  rating: 1 | 2 | 3 | 4;
  state: SchedulerState;
  scheduledDays: number;
  learningStep: number;
}

export interface ReviewCardRecord {
  wordId: number;
  card: SchedulerCard;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewEvent {
  eventId: string;
  sessionId: string;
  wordId: number;
  rating: ReviewRating;
  reviewedAt: string;
  previousDueAt: string;
  nextDueAt: string;
  schedulerLog: SchedulerLog;
}

/** Wire format mirrors client schema v1; ownership is derived from authenticated request context. */
export interface ReviewStatePayload {
  schemaVersion: 1;
  ownerId: null;
  schedulerConfig: SchedulerConfig;
  cards: ReviewCardRecord[];
  history: ReviewEvent[];
}

export interface StoredReviewState extends Omit<ReviewStatePayload, 'ownerId'> {
  ownerId: string;
  revision: number;
}

export interface ReviewStatistics {
  eligibleCardCount: number;
  dueCardCount: number;
  reviewsToday: number;
  nextDueAt: string | null;
}

export interface ReviewSnapshot {
  state: ReviewStatePayload;
  revision: number;
}

export interface ReviewRepository {
  findByOwner(ownerId: string): Promise<StoredReviewState | null>;
  createForOwner(ownerId: string, state: ReviewStatePayload): Promise<StoredReviewState>;
  replaceIfRevisionMatches(
    ownerId: string,
    expectedRevision: number,
    state: ReviewStatePayload,
  ): Promise<StoredReviewState | null>;
}

export class ReviewConflictError extends Error {
  constructor(message = 'Review state changed; reload it before retrying.') {
    super(message);
    this.name = 'ReviewConflictError';
  }
}

export class ReviewNotFoundError extends Error {
  constructor(message = 'The review card does not exist.') {
    super(message);
    this.name = 'ReviewNotFoundError';
  }
}

export class ReviewValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReviewValidationError';
  }
}

export class ReviewDataIntegrityError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = 'ReviewDataIntegrityError';
    if (cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = cause;
    }
  }
}
