import { TestBed } from '@angular/core/testing';
import { VocabularyStorageService } from './vocabulary-storage.service';

describe('VocabularyStorageService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns safe defaults when stored data is missing or invalid', () => {
    TestBed.resetTestingModule();
    localStorage.setItem('lexora-vocabulary-state', '{bad json');
    const service = TestBed.inject(VocabularyStorageService);

    expect(service.load().dailyGoal).toBe(10);
    expect(service.load().savedWordIds).toEqual([]);
  });

  it('restores valid state and removes duplicate IDs', () => {
    TestBed.resetTestingModule();
    localStorage.setItem('lexora-vocabulary-state', JSON.stringify({
      savedWordIds: [1, 1, -2, 'bad'],
      learnedWordIds: [2, 2, 5],
      learnedToday: 4,
      dailyGoal: 12,
      progressDate: '2099-01-01',
    }));
    const service = TestBed.inject(VocabularyStorageService);
    const state = service.load();

    expect(state.savedWordIds).toEqual([1]);
    expect(state.learnedWordIds).toEqual([2, 5]);
    expect(state.dailyGoal).toBe(12);
  });

  it('persists and clears vocabulary state', () => {
    TestBed.resetTestingModule();
    const service = TestBed.inject(VocabularyStorageService);
    service.save({
      savedWordIds: [3, 3],
      learnedWordIds: [4, 4],
      learnedToday: 2,
      dailyGoal: 8,
      progressDate: '2099-01-01',
    });

    const state = service.load();
    expect(state.savedWordIds).toEqual([3]);
    expect(state.learnedWordIds).toEqual([4]);
    expect(state.dailyGoal).toBe(8);

    service.clear();
    expect(localStorage.getItem('lexora-vocabulary-state')).toBeNull();
  });
});
