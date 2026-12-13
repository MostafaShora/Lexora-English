import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  LucideBell,
  LucideBookOpen,
  LucideChartNoAxesCombined,
  LucideChevronDown,
  LucideCircleHelp,
  LucideFlame,
  LucideGlobe,
  LucideLayoutDashboard,
  LucideLibrary,
  LucideMenu,
  LucideMoon,
  LucideRotateCcw,
  LucideSearch,
  LucideSettings,
  LucideSun,
  LucideX,
} from '@lucide/angular';
import { UiPreferencesService } from './core/services/ui-preferences.service';
import { TranslationService } from './core/i18n/translation.service';

@Component({
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    LucideBell,
    LucideBookOpen,
    LucideChartNoAxesCombined,
    LucideChevronDown,
    LucideCircleHelp,
    LucideFlame,
    LucideGlobe,
    LucideLayoutDashboard,
    LucideLibrary,
    LucideMenu,
    LucideMoon,
    LucideRotateCcw,
    LucideSearch,
    LucideSettings,
    LucideSun,
    LucideX,
  ],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly preferences = inject(UiPreferencesService);
  protected readonly translations = inject(TranslationService);
  private readonly router = inject(Router);
  protected readonly mobileMenuOpen = signal(false);
  protected readonly profileOpen = signal(false);
  protected readonly notificationsOpen = signal(false);
  protected readonly languageOpen = signal(false);
  protected readonly searchQuery = signal('');

  protected readonly navigation = [
    { label: 'Dashboard', route: '/dashboard', icon: 'dashboard' },
    { label: 'Learn Words', route: '/learn', icon: 'learn' },
    { label: 'Review', route: '/review', icon: 'review' },
    { label: 'Progress', route: '/progress', icon: 'progress' },
    { label: 'Words Library', route: '/library', icon: 'library' },
    { label: 'Settings', route: '/settings', icon: 'settings' },
  ];

  protected navigationLabel(icon: string): string {
    const keys = {
      dashboard: 'nav.dashboard',
      learn: 'nav.learn',
      review: 'nav.review',
      progress: 'nav.progress',
      library: 'nav.library',
      settings: 'nav.settings',
    } as const;
    return this.translations.t(keys[icon as keyof typeof keys]);
  }

  protected toggleMobileMenu(): void {
    this.mobileMenuOpen.update((open) => !open);
  }

  protected closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  protected toggleProfile(): void {
    this.profileOpen.update((open) => !open);
    this.notificationsOpen.set(false);
    this.languageOpen.set(false);
  }

  protected toggleNotifications(): void {
    this.notificationsOpen.update((open) => !open);
    this.profileOpen.set(false);
    this.languageOpen.set(false);
  }

  protected toggleLanguage(): void {
    this.languageOpen.update((open) => !open);
    this.profileOpen.set(false);
    this.notificationsOpen.set(false);
  }

  protected updateSearch(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  protected submitSearch(): void {
    const query = this.searchQuery().trim();
    if (query) {
      void this.router.navigate(['/library'], { queryParams: { q: query } });
      this.mobileMenuOpen.set(false);
    }
  }

  protected setLanguage(language: 'en' | 'ar'): void {
    this.preferences.setLanguage(language);
    this.languageOpen.set(false);
  }
}
