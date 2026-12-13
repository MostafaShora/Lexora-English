import { Injectable, inject, signal } from '@angular/core';
import { UiPreferencesService } from '../services/ui-preferences.service';
import { TranslationKey } from './translation.model';
import { ar } from './translations/ar';
import { en } from './translations/en';

@Injectable({ providedIn: 'root' })
export class TranslationService {
  private readonly preferences = inject(UiPreferencesService);
  readonly language = this.preferences.language;

  t(key: TranslationKey): string {
    const dictionary = this.language() === 'ar' ? ar : en;
    return dictionary[key];
  }

  formatNumber(value: number): string {
    return new Intl.NumberFormat(this.language() === 'ar' ? 'ar-EG' : 'en-US').format(value);
  }

  formatPercent(value: number): string {
    return new Intl.NumberFormat(this.language() === 'ar' ? 'ar-EG' : 'en-US', {
      style: 'percent',
      maximumFractionDigits: 0,
    }).format(value);
  }
}
