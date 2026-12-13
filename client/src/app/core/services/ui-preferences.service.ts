import { Injectable, signal } from '@angular/core';
import type { LanguageMode } from '../i18n/translation.model';

export type ThemeMode = 'light' | 'dark';

@Injectable({ providedIn: 'root' })
export class UiPreferencesService {
  readonly theme = signal<ThemeMode>('light');
  readonly language = signal<LanguageMode>('en');

  constructor() {
    const storedTheme = localStorage.getItem('lexora-theme') as ThemeMode | null;
    const storedLanguage = localStorage.getItem('lexora-language') as LanguageMode | null;
    this.theme.set(storedTheme === 'dark' ? 'dark' : 'light');
    this.language.set(storedLanguage === 'ar' ? 'ar' : 'en');
    this.apply();
  }

  toggleTheme(): void {
    this.theme.update((current) => (current === 'light' ? 'dark' : 'light'));
    localStorage.setItem('lexora-theme', this.theme());
    this.apply();
  }

  setLanguage(language: LanguageMode): void {
    this.language.set(language);
    localStorage.setItem('lexora-language', language);
    this.apply();
  }

  private apply(): void {
    document.documentElement.dataset['theme'] = this.theme();
    document.documentElement.lang = this.language();
    document.documentElement.dir = this.language() === 'ar' ? 'rtl' : 'ltr';
  }
}
