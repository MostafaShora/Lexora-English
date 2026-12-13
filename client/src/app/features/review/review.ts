import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideBookOpen,
  LucideCalendarClock,
  LucideCheck,
  LucideCircleAlert,
  LucideRotateCcw,
  LucideVolume2,
} from '@lucide/angular';
import { PronunciationService } from '../../core/services/pronunciation.service';
import { ReviewPersistenceError } from '../../core/services/review-repository';
import { VocabularyStorageService } from '../../core/services/vocabulary-storage.service';
import { TranslationKey } from '../../core/i18n/translation.model';
import { TranslationService } from '../../core/i18n/translation.service';
import { vocabularyWords } from '../vocabulary/data/vocabulary.mock';
import { VocabularyWord } from '../vocabulary/models/vocabulary.model';
import {
  ReviewRating,
  ReviewSession,
  ReviewSessionProgress,
  ReviewStatistics,
} from './models/review.model';
import { ReviewService } from './review.service';

type ReviewPage = 'loading' | 'dashboard' | 'session' | 'summary' | 'error';
type ReviewError = 'load' | 'save' | 'persistence' | 'missing-word' | 'unavailable-learned';

const EMPTY_RATING_COUNTS: Record<ReviewRating, number> = {
  again: 0,
  hard: 0,
  good: 0,
  easy: 0,
};

const WORDS_BY_ID = new Map<number, VocabularyWord>(
  vocabularyWords.map((word) => [word.id, word]),
);

@Component({
  selector: 'app-review',
  imports: [
    RouterLink,
    LucideArrowLeft,
    LucideArrowRight,
    LucideBookOpen,
    LucideCalendarClock,
    LucideCheck,
    LucideCircleAlert,
    LucideRotateCcw,
    LucideVolume2,
  ],
  templateUrl: './review.html',
})
export class Review implements OnInit {
  protected readonly translations = inject(TranslationService);
  private readonly vocabularyStorage = inject(VocabularyStorageService);
  private readonly reviewService = inject(ReviewService);
  private readonly pronunciation = inject(PronunciationService);

  protected readonly page = signal<ReviewPage>('loading');
  protected readonly statistics = signal<ReviewStatistics | null>(null);
  protected readonly learnedWordIds = signal<number[]>([]);
  protected readonly dashboardError = signal<ReviewError | null>(null);
  protected readonly actionError = signal<ReviewError | null>(null);
  protected readonly audioUnavailable = signal(false);
  protected readonly sessionProgress = signal<ReviewSessionProgress | null>(null);
  protected readonly startingSession = signal(false);
  protected readonly savingRating = signal(false);
  protected readonly showExitConfirmation = signal(false);
  protected readonly answerRevealed = signal(false);

  protected readonly currentWord = computed(() => {
    const progress = this.sessionProgress();
    if (!progress || progress.status !== 'active') return null;
    const wordId = progress.wordIds[progress.currentPosition];
    return wordId === undefined ? null : WORDS_BY_ID.get(wordId) ?? null;
  });

  protected readonly sessionProgressPercent = computed(() => {
    const progress = this.sessionProgress();
    if (!progress || progress.wordIds.length === 0) return 0;
    return Math.round((progress.completedWordIds.length / progress.wordIds.length) * 100);
  });

  protected readonly ratingOptions: Array<{
    rating: ReviewRating;
    label: TranslationKey;
    hint: TranslationKey;
  }> = [
    { rating: 'again', label: 'review.again', hint: 'review.againHint' },
    { rating: 'hard', label: 'review.hard', hint: 'review.hardHint' },
    { rating: 'good', label: 'review.good', hint: 'review.goodHint' },
    { rating: 'easy', label: 'review.easy', hint: 'review.easyHint' },
  ];

  ngOnInit(): void {
    void this.loadDashboard();
  }

  protected async loadDashboard(): Promise<void> {
    this.page.set('loading');
    this.dashboardError.set(null);
    this.statistics.set(null);

    try {
      const storedLearnedWordIds = [...new Set(this.vocabularyStorage.load().learnedWordIds)];
      const learnedWordIds = storedLearnedWordIds.filter((wordId) => WORDS_BY_ID.has(wordId));
      this.learnedWordIds.set(learnedWordIds);
      this.statistics.set(await this.reviewService.getStatistics(learnedWordIds));
      if (learnedWordIds.length !== storedLearnedWordIds.length) {
        this.dashboardError.set('unavailable-learned');
      }
      this.page.set('dashboard');
    } catch (error: unknown) {
      this.dashboardError.set(error instanceof ReviewPersistenceError ? 'persistence' : 'load');
      this.page.set('error');
    }
  }

  protected async startSession(): Promise<void> {
    if (this.startingSession() || this.sessionProgress() || this.page() !== 'dashboard') return;
    if ((this.statistics()?.dueCardCount ?? 0) === 0) return;

    this.startingSession.set(true);
    this.dashboardError.set(null);
    try {
      const session = await this.reviewService.startSession(this.learnedWordIds());
      if (session.wordIds.length === 0) {
        await this.loadDashboard();
        return;
      }

      if (session.wordIds.some((wordId) => !WORDS_BY_ID.has(wordId))) {
        this.reviewService.closeSession(session.id);
        this.dashboardError.set('missing-word');
        return;
      }

      this.sessionProgress.set(this.createSessionProgress(session));
      this.actionError.set(null);
      this.answerRevealed.set(false);
      this.page.set('session');
    } catch (error: unknown) {
      this.dashboardError.set(error instanceof ReviewPersistenceError ? 'persistence' : 'load');
    } finally {
      this.startingSession.set(false);
    }
  }

  protected revealAnswer(): void {
    if (!this.savingRating() && this.currentWord()) this.answerRevealed.set(true);
  }

  protected async rateWord(rating: ReviewRating): Promise<void> {
    const progress = this.sessionProgress();
    const wordId = progress?.wordIds[progress.currentPosition];
    if (
      !progress ||
      progress.status !== 'active' ||
      !this.answerRevealed() ||
      this.savingRating() ||
      wordId === undefined
    ) {
      return;
    }

    this.savingRating.set(true);
    this.actionError.set(null);
    try {
      await this.reviewService.recordRating(progress.id, wordId, rating);
      const completedWordIds = [...progress.completedWordIds, wordId];
      const ratingCounts = {
        ...progress.ratingCounts,
        [rating]: progress.ratingCounts[rating] + 1,
      };
      const isComplete = completedWordIds.length === progress.wordIds.length;

      this.sessionProgress.set({
        ...progress,
        currentPosition: isComplete ? progress.currentPosition : progress.currentPosition + 1,
        completedWordIds,
        ratingCounts,
        completedAt: isComplete ? new Date().toISOString() : null,
        status: isComplete ? 'completed' : 'active',
      });
      this.answerRevealed.set(false);

      if (isComplete) {
        this.reviewService.closeSession(progress.id);
        this.page.set('summary');
      }
    } catch (error: unknown) {
      this.actionError.set(error instanceof ReviewPersistenceError ? 'persistence' : 'save');
    } finally {
      this.savingRating.set(false);
    }
  }

  protected playPronunciation(word: VocabularyWord): void {
    this.audioUnavailable.set(!this.pronunciation.speakEnglish(word.word));
  }

  protected requestSessionExit(): void {
    if (!this.savingRating() && this.sessionProgress()?.status === 'active') {
      this.showExitConfirmation.set(true);
    }
  }

  protected continueSession(): void {
    this.showExitConfirmation.set(false);
  }

  protected discardSession(): void {
    const progress = this.sessionProgress();
    if (!progress || progress.status !== 'active' || this.savingRating()) return;

    this.reviewService.closeSession(progress.id);
    this.sessionProgress.set({ ...progress, status: 'discarded' });
    this.showExitConfirmation.set(false);
    this.answerRevealed.set(false);
    this.actionError.set(null);
    void this.loadDashboard();
  }

  protected returnToReview(): void {
    this.sessionProgress.set(null);
    this.actionError.set(null);
    void this.loadDashboard();
  }

  canDeactivate(): boolean {
    const progress = this.sessionProgress();
    if (!progress || progress.status !== 'active') return true;
    if (this.savingRating()) return false;
    if (!window.confirm(this.translations.t('review.confirmExitMessage'))) return false;

    this.reviewService.closeSession(progress.id);
    this.sessionProgress.set({ ...progress, status: 'discarded' });
    return true;
  }

  @HostListener('window:beforeunload', ['$event'])
  protected confirmBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.sessionProgress()?.status !== 'active') return;
    event.preventDefault();
    event.returnValue = '';
  }

  protected formatDate(value: string | null): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    const locale = this.translations.language() === 'ar' ? 'ar-EG' : 'en-US';
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }

  protected formatDuration(progress: ReviewSessionProgress): string {
    if (!progress.completedAt) return '—';
    const durationSeconds = Math.max(
      0,
      Math.floor((new Date(progress.completedAt).getTime() - new Date(progress.startedAt).getTime()) / 1000),
    );
    const minutes = Math.floor(durationSeconds / 60);
    const seconds = durationSeconds % 60;
    const locale = this.translations.language() === 'ar' ? 'ar-EG' : 'en-US';
    const formattedMinutes = new Intl.NumberFormat(locale, { useGrouping: false }).format(minutes);
    const formattedSeconds = new Intl.NumberFormat(locale, {
      minimumIntegerDigits: 2,
      useGrouping: false,
    }).format(seconds);
    return `${formattedMinutes}:${formattedSeconds}`;
  }

  protected pageErrorMessage(error: ReviewError | null): string {
    if (error === 'persistence') return this.translations.t('review.persistenceError');
    if (error === 'missing-word') return this.translations.t('review.missingWordData');
    if (error === 'unavailable-learned') return this.translations.t('review.unavailableLearned');
    return this.translations.t('review.loadError');
  }

  protected actionErrorMessage(error: ReviewError | null): string {
    if (error === 'persistence') return this.translations.t('review.persistenceError');
    return this.translations.t('review.saveError');
  }

  private createSessionProgress(session: ReviewSession): ReviewSessionProgress {
    return {
      id: session.id,
      ownerId: session.ownerId,
      startedAt: session.startedAt,
      wordIds: [...session.wordIds],
      currentPosition: 0,
      completedWordIds: [],
      ratingCounts: { ...EMPTY_RATING_COUNTS },
      completedAt: null,
      status: 'active',
    };
  }
}
