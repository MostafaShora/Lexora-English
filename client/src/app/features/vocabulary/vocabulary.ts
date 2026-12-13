import { Component, computed, ErrorHandler, inject, signal } from '@angular/core';
import {
  LucideArrowRight,
  LucideBookmark,
  LucideBookmarkCheck,
  LucideCheck,
  LucideChevronDown,
  LucideSearch,
  LucideSlidersHorizontal,
  LucideVolume2,
  LucideX,
} from '@lucide/angular';
import { TranslationService } from '../../core/i18n/translation.service';
import { vocabularyWords } from './data/vocabulary.mock';
import { DifficultyLevel, LearningStatus, VocabularyWord, WordCategory } from './models/vocabulary.model';
import { VocabularyStorageService } from '../../core/services/vocabulary-storage.service';
import { VocabularyState } from './models/vocabulary-state.model';
import { ReviewService } from '../review/review.service';

@Component({
  selector: 'app-vocabulary',
  imports: [
    LucideArrowRight,
    LucideBookmark,
    LucideBookmarkCheck,
    LucideCheck,
    LucideChevronDown,
    LucideSearch,
    LucideSlidersHorizontal,
    LucideVolume2,
    LucideX,
  ],
  templateUrl: './vocabulary.html',
})
export class Vocabulary {
  protected readonly translations = inject(TranslationService);
  private readonly storage = inject(VocabularyStorageService);
  private readonly reviewService = inject(ReviewService);
  private readonly errorHandler = inject(ErrorHandler);
  private readonly initialState: VocabularyState = this.storage.load();
  protected readonly words = signal<VocabularyWord[]>(vocabularyWords);
  protected readonly searchQuery = signal('');
  protected readonly difficulty = signal<DifficultyLevel | 'all'>('all');
  protected readonly category = signal<WordCategory | 'all'>('all');
  protected readonly partOfSpeech = signal<string>('all');
  protected readonly status = signal<LearningStatus | 'all'>('all');
  protected readonly sort = signal<'newest' | 'name' | 'level-low' | 'level-high'>('newest');
  protected readonly selectedWord = signal<VocabularyWord | null>(null);
  protected readonly savedIds = signal(new Set<number>(this.initialState.savedWordIds));
  protected readonly learnedIds = signal(new Set<number>(this.initialState.learnedWordIds));
  protected readonly learnedToday = signal(this.initialState.learnedToday);
  protected readonly dailyGoal = signal(this.initialState.dailyGoal);
  protected readonly audioNotice = signal('');

  protected readonly difficulties: Array<DifficultyLevel | 'all'> = ['all', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  protected readonly categories: Array<WordCategory | 'all'> = ['all', 'Daily Life', 'Education', 'Technology', 'Business', 'Communication', 'Travel'];
  protected readonly partsOfSpeech = ['all', 'Adjective', 'Noun', 'Verb'];
  protected readonly statuses: Array<LearningStatus | 'all'> = ['all', 'learned', 'saved', 'new'];

  protected readonly filteredWords = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const difficulty = this.difficulty();
    const category = this.category();
    const part = this.partOfSpeech();
    const status = this.status();
    const learned = this.learnedIds();
    const saved = this.savedIds();

    let result = this.words().filter((word) => {
      const matchesSearch = !query ||
        word.word.toLowerCase().includes(query) ||
        word.definition.toLowerCase().includes(query) ||
        word.arabicTranslation.includes(query);
      const matchesDifficulty = difficulty === 'all' || word.difficulty === difficulty;
      const matchesCategory = category === 'all' || word.categoryEn === category;
      const matchesPart = part === 'all' ||
        word.partOfSpeechEn.toLowerCase() === part.toLowerCase();
      const matchesStatus = status === 'all' ||
        (status === 'learned' && learned.has(word.id)) ||
        (status === 'saved' && saved.has(word.id)) ||
        (status === 'new' && !learned.has(word.id));
      return matchesSearch && matchesDifficulty && matchesCategory && matchesPart && matchesStatus;
    });

    return [...result].sort((a, b) => {
      if (this.sort() === 'name') return a.word.localeCompare(b.word);
      if (this.sort() === 'level-low') return this.levelRank(a.difficulty) - this.levelRank(b.difficulty);
      if (this.sort() === 'level-high') return this.levelRank(b.difficulty) - this.levelRank(a.difficulty);
      return b.id - a.id;
    });
  });

  protected readonly remainingWords = computed(() =>
    Math.max(this.dailyGoal() - this.learnedToday(), 0),
  );

  protected readonly progressPercent = computed(() =>
    Math.round((this.learnedToday() / this.dailyGoal()) * 100),
  );

  protected updateSearch(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  protected setDifficulty(event: Event): void {
    this.difficulty.set((event.target as HTMLSelectElement).value as DifficultyLevel | 'all');
  }

  protected setCategory(event: Event): void {
    this.category.set((event.target as HTMLSelectElement).value as WordCategory | 'all');
  }

  protected setPartOfSpeech(event: Event): void {
    this.partOfSpeech.set((event.target as HTMLSelectElement).value);
  }

  protected setStatus(event: Event): void {
    this.status.set((event.target as HTMLSelectElement).value as LearningStatus | 'all');
  }

  protected setSort(event: Event): void {
    this.sort.set((event.target as HTMLSelectElement).value as 'newest' | 'name' | 'level-low' | 'level-high');
  }

  protected clearFilters(): void {
    this.searchQuery.set('');
    this.difficulty.set('all');
    this.category.set('all');
    this.partOfSpeech.set('all');
    this.status.set('all');
  }

  protected toggleSaved(word: VocabularyWord): void {
    this.savedIds.update((current) => {
      const next = new Set(current);
      if (next.has(word.id)) next.delete(word.id);
      else next.add(word.id);
      return next;
    });
    this.persist();
  }

  protected isSaved(word: VocabularyWord): boolean {
    return this.savedIds().has(word.id);
  }

  protected isLearned(word: VocabularyWord): boolean {
    return this.learnedIds().has(word.id);
  }

  protected markLearned(word: VocabularyWord): Promise<void> {
    if (this.learnedIds().has(word.id)) return Promise.resolve();
    this.learnedIds.update((current) => new Set(current).add(word.id));
    this.learnedToday.update((current) => Math.min(current + 1, this.dailyGoal()));
    this.persist();
    return this.reviewService
      .synchronizeEligibleWords([...this.learnedIds()])
      .then(() => undefined)
      .catch((error: unknown) => {
        this.errorHandler.handleError(error);
      });
  }

  protected adjustDailyGoal(delta: number): void {
    this.dailyGoal.update((goal) => Math.min(30, Math.max(1, goal + delta)));
    this.learnedToday.update((current) => Math.min(current, this.dailyGoal()));
    this.persist();
  }

  protected openDetails(word: VocabularyWord): void {
    this.selectedWord.set(word);
  }

  protected closeDetails(): void {
    this.selectedWord.set(null);
  }

  protected speak(word: VocabularyWord): void {
    if (!('speechSynthesis' in window)) {
      this.audioNotice.set(this.translations.t('learn.audioUnavailable'));
      return;
    }
    this.audioNotice.set('');
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word.word);
    utterance.lang = 'en-US';
    window.speechSynthesis.speak(utterance);
  }

  protected categoryLabel(category: string): string {
    if (this.translations.language() === 'en') return category;
    const categories: Record<string, string> = {
      'Daily Life': 'الحياة اليومية',
      Education: 'التعليم',
      Technology: 'التقنية',
      Business: 'الأعمال',
      Communication: 'التواصل',
      Travel: 'السفر',
    };
    return categories[category] ?? category;
  }

  protected difficultyLabel(value: DifficultyLevel | 'all'): string {
    return value === 'all' ? this.translations.t('learn.all') : value;
  }

  protected statusLabel(value: LearningStatus | 'all'): string {
    const keys = {
      all: 'learn.all',
      learned: 'learn.learned',
      saved: 'learn.saved',
      new: 'learn.notLearned',
    } as const;
    return this.translations.t(keys[value]);
  }

  protected partLabel(value: string): string {
    if (value === 'all') return this.translations.t('learn.all');
    if (this.translations.language() === 'ar') {
      return value === 'Adjective' ? 'صفة' : value === 'Noun' ? 'اسم' : 'فعل';
    }
    return value;
  }

  protected sortLabel(value: 'newest' | 'name' | 'level-low' | 'level-high'): string {
    const keys = {
      newest: 'learn.newest',
      name: 'learn.nameAZ',
      'level-low': 'learn.levelLow',
      'level-high': 'learn.levelHigh',
    } as const;
    return this.translations.t(keys[value]);
  }

  private levelRank(level: DifficultyLevel): number {
    return ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].indexOf(level);
  }

  private persist(): void {
    this.storage.save({
      savedWordIds: [...this.savedIds()],
      learnedWordIds: [...this.learnedIds()],
      learnedToday: this.learnedToday(),
      dailyGoal: this.dailyGoal(),
      progressDate: '',
    });
  }
}
