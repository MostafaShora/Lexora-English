import { Injectable } from '@angular/core';
import { VocabularyState } from '../../features/vocabulary/models/vocabulary-state.model';

@Injectable({ providedIn: 'root' })
export class VocabularyStorageService {
  private readonly storageKey = 'lexora-vocabulary-state';
  private readonly defaultState: VocabularyState = {
    savedWordIds: [],
    learnedWordIds: [2, 8, 9],
    learnedToday: 3,
    dailyGoal: 10,
    progressDate: this.today(),
  };

  load(): VocabularyState {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return { ...this.defaultState };

      const parsed = JSON.parse(raw) as Partial<VocabularyState>;
      const savedWordIds = this.validIds(parsed.savedWordIds);
      const learnedWordIds = this.validIds(parsed.learnedWordIds);
      const dailyGoal = this.validPositiveInteger(parsed.dailyGoal) ?? this.defaultState.dailyGoal;
      const storedProgress = this.validNonNegativeInteger(parsed.learnedToday);
      const progressDate = typeof parsed.progressDate === 'string'
        ? parsed.progressDate
        : this.today();

      return {
        savedWordIds,
        learnedWordIds,
        learnedToday: progressDate === this.today()
          ? Math.min(storedProgress ?? this.defaultState.learnedToday, dailyGoal)
          : 0,
        dailyGoal,
        progressDate: this.today(),
      };
    } catch {
      return { ...this.defaultState };
    }
  }

  save(state: VocabularyState): void {
    try {
      const safeState: VocabularyState = {
        savedWordIds: [...new Set(state.savedWordIds)],
        learnedWordIds: [...new Set(state.learnedWordIds)],
        learnedToday: this.validNonNegativeInteger(state.learnedToday) ?? 0,
        dailyGoal: this.validPositiveInteger(state.dailyGoal) ?? this.defaultState.dailyGoal,
        progressDate: this.today(),
      };
      localStorage.setItem(this.storageKey, JSON.stringify(safeState));
    } catch {
      // Storage can be unavailable in privacy modes; the in-memory UI remains usable.
    }
  }

  clear(): void {
    try {
      localStorage.removeItem(this.storageKey);
    } catch {
      // Storage can be unavailable in privacy modes.
    }
  }

  private today(): string {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private validIds(value: unknown): number[] {
    return Array.isArray(value)
      ? [...new Set(value.filter((item): item is number =>
        typeof item === 'number' && Number.isInteger(item) && item > 0))]
      : [];
  }

  private validPositiveInteger(value: unknown): number | null {
    return typeof value === 'number' && Number.isInteger(value) && value > 0
      ? value
      : null;
  }

  private validNonNegativeInteger(value: unknown): number | null {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0
      ? value
      : null;
  }
}
