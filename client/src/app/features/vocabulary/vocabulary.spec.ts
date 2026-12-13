import { TestBed } from '@angular/core/testing';
import { Vocabulary } from './vocabulary';
import { vocabularyWords } from './data/vocabulary.mock';
import { REVIEW_REPOSITORY } from '../../core/services/review-repository';
import { LocalStorageReviewRepository } from '../../core/services/review-storage.repository';
import { ReviewService } from '../review/review.service';

interface VocabularyTestView {
  searchQuery: () => string;
  filteredWords: () => typeof vocabularyWords;
  updateSearch: (event: Event) => void;
  clearFilters: () => void;
  setDifficulty: (event: Event) => void;
  setCategory: (event: Event) => void;
  setPartOfSpeech: (event: Event) => void;
  setStatus: (event: Event) => void;
  toggleSaved: (word: (typeof vocabularyWords)[number]) => void;
  isSaved: (word: (typeof vocabularyWords)[number]) => boolean;
  markLearned: (word: (typeof vocabularyWords)[number]) => Promise<void>;
  isLearned: (word: (typeof vocabularyWords)[number]) => boolean;
  learnedIds: () => Set<number>;
  learnedToday: () => number;
  dailyGoal: () => number;
  adjustDailyGoal: (delta: number) => void;
  openDetails: (word: (typeof vocabularyWords)[number]) => void;
  closeDetails: () => void;
  selectedWord: () => (typeof vocabularyWords)[number] | null;
}

describe('Vocabulary', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('filters by search and combines difficulty and category filters', async () => {
    await TestBed.configureTestingModule({
      imports: [Vocabulary],
      providers: [
        LocalStorageReviewRepository,
        { provide: REVIEW_REPOSITORY, useExisting: LocalStorageReviewRepository },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(Vocabulary);
    fixture.detectChanges();
    const view = fixture.componentInstance as unknown as VocabularyTestView;

    const search = document.createElement('input');
    search.value = 'efficient';
    view.updateSearch({ target: search } as unknown as Event);
    expect(view.filteredWords().map((word) => word.word)).toEqual(['Efficient']);

    view.clearFilters();
    view.setDifficulty({ target: { value: 'B1' } } as unknown as Event);
    view.setCategory({ target: { value: 'Technology' } } as unknown as Event);
    const matches = view.filteredWords();
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every((word) => word.difficulty === 'B1' && word.categoryEn === 'Technology')).toBe(true);
  });

  it('clears filters and restores the full vocabulary', async () => {
    await TestBed.configureTestingModule({
      imports: [Vocabulary],
      providers: [
        LocalStorageReviewRepository,
        { provide: REVIEW_REPOSITORY, useExisting: LocalStorageReviewRepository },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(Vocabulary);
    fixture.detectChanges();
    const view = fixture.componentInstance as unknown as VocabularyTestView;

    const search = document.createElement('input');
    search.value = 'unlikely-result';
    view.updateSearch({ target: search } as unknown as Event);
    expect(view.filteredWords()).toEqual([]);

    view.clearFilters();
    expect(view.filteredWords().length).toBe(vocabularyWords.length);
  });

  it('saves, unsaves, and marks words learned persistently', async () => {
    await TestBed.configureTestingModule({
      imports: [Vocabulary],
      providers: [
        LocalStorageReviewRepository,
        { provide: REVIEW_REPOSITORY, useExisting: LocalStorageReviewRepository },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(Vocabulary);
    fixture.detectChanges();
    const view = fixture.componentInstance as unknown as VocabularyTestView;
    const word = vocabularyWords[0];

    view.toggleSaved(word);
    expect(view.isSaved(word)).toBe(true);

    view.toggleSaved(word);
    expect(view.isSaved(word)).toBe(false);

    view.toggleSaved(word);
    const learnedBefore = view.learnedToday();
    await view.markLearned(word);
    expect(view.isLearned(word)).toBe(true);
    expect(view.learnedToday()).toBe(learnedBefore + 1);
    const reviewState = await TestBed.inject(ReviewService).getDueCards([...view.learnedIds()]);
    expect(reviewState.map((record) => record.wordId)).toContain(word.id);

    view.adjustDailyGoal(2);
    expect(view.dailyGoal()).toBe(12);
  });

  it('opens and closes word details', async () => {
    await TestBed.configureTestingModule({
      imports: [Vocabulary],
      providers: [
        LocalStorageReviewRepository,
        { provide: REVIEW_REPOSITORY, useExisting: LocalStorageReviewRepository },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(Vocabulary);
    fixture.detectChanges();
    const view = fixture.componentInstance as unknown as VocabularyTestView;
    const word = vocabularyWords[4];

    view.openDetails(word);
    expect(view.selectedWord()?.id).toBe(word.id);
    view.closeDetails();
    expect(view.selectedWord()).toBeNull();
  });
});
