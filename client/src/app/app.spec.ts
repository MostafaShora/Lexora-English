import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { UiPreferencesService } from './core/services/ui-preferences.service';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    })
      .compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render Lexora navigation', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Lexora');
  });

  it('persists and applies Arabic language preference', () => {
    const preferences = TestBed.inject(UiPreferencesService);
    preferences.setLanguage('ar');

    expect(localStorage.getItem('lexora-language')).toBe('ar');
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('restores persisted theme and language preferences', () => {
    localStorage.setItem('lexora-theme', 'dark');
    localStorage.setItem('lexora-language', 'en');
    const preferences = TestBed.inject(UiPreferencesService);

    expect(preferences.theme()).toBe('dark');
    expect(preferences.language()).toBe('en');
  });
});
