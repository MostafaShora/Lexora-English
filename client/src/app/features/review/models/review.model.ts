import type { DefaultSchedulerCard, DefaultSchedulerRevlog } from 'ts-fsrs';

export type ReviewOwnerId = string | null;
export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';
export type ReviewSchedulerCard = DefaultSchedulerCard<'FSRS-7'>;
export type ReviewSchedulerLog = DefaultSchedulerRevlog<'FSRS-7'>;

export const REVIEW_SCHEDULER_CONFIG = {
  packageVersion: '6.0.1',
  modelVersion: 'FSRS-7',
  configVersion: 1,
  desiredRetention: 0.9,
  enableFuzz: false,
  enableShortTerm: true,
} as const;

export type SerializedReviewCard = Omit<ReviewSchedulerCard, 'dueAt' | 'lastReviewAt'> & {
  dueAt: string;
  lastReviewAt: string | null;
};

export type SerializedReviewLog = Omit<
  ReviewSchedulerLog,
  'dueAt' | 'lastReviewAt' | 'reviewTime'
> & {
  dueAt: string;
  lastReviewAt: string | null;
  reviewTime: string;
};

export interface ReviewCardRecord {
  wordId: number;
  card: SerializedReviewCard;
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
  schedulerLog: SerializedReviewLog;
}

export interface ReviewState {
  schemaVersion: 1;
  ownerId: ReviewOwnerId;
  schedulerConfig: typeof REVIEW_SCHEDULER_CONFIG;
  cards: ReviewCardRecord[];
  history: ReviewEvent[];
}

export interface ReviewSession {
  id: string;
  ownerId: ReviewOwnerId;
  startedAt: string;
  wordIds: number[];
  processedWordIds: number[];
}

export type ReviewSessionStatus = 'active' | 'completed' | 'discarded';

export interface ReviewSessionProgress {
  id: string;
  ownerId: ReviewOwnerId;
  startedAt: string;
  wordIds: number[];
  currentPosition: number;
  completedWordIds: number[];
  ratingCounts: Record<ReviewRating, number>;
  completedAt: string | null;
  status: ReviewSessionStatus;
}

export interface ReviewStatistics {
  eligibleCardCount: number;
  dueCardCount: number;
  reviewsToday: number;
  nextDueAt: string | null;
}

export interface ReviewResult {
  card: ReviewCardRecord;
  event: ReviewEvent;
}
