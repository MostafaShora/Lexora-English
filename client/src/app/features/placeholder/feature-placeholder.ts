import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideConstruction } from '@lucide/angular';
import { TranslationService } from '../../core/i18n/translation.service';

@Component({
  selector: 'app-feature-placeholder',
  imports: [RouterLink, LucideArrowLeft, LucideConstruction],
  template: `
    <section class="mx-auto max-w-[620px] px-6 py-[48px] text-center md:mt-[10vh]">
      <span class="mx-auto mb-5 grid h-[58px] w-[58px] place-items-center rounded-[18px] bg-[var(--color-primary-soft)] text-[var(--color-primary)]"><svg lucideConstruction [size]="28"></svg></span>
      <p class="text-xs font-bold uppercase tracking-[.12em] text-[var(--color-primary)]">Lexora</p>
      <h1 class="mb-3 mt-2 text-[clamp(28px,5vw,42px)] font-bold text-[var(--color-navy)]">{{ translatedTitle }}</h1>
      <p class="text-[var(--color-muted)]">{{ translations.t('placeholder.message') }}</p>
      <a class="mx-auto mt-6 flex w-fit items-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 py-2.5 text-sm font-bold text-white" routerLink="/dashboard"><svg lucideArrowLeft [size]="16"></svg> {{ translations.t('placeholder.back') }}</a>
    </section>
  `,
})
export class FeaturePlaceholder {
  private readonly route = inject(ActivatedRoute);
  protected readonly translations = inject(TranslationService);
  protected get translatedTitle(): string {
    const segment = this.route.snapshot.url.at(-1)?.path ?? 'feature';
    const keys: Record<string, 'nav.review' | 'nav.progress' | 'nav.library' | 'nav.settings'> = {
      review: 'nav.review', progress: 'nav.progress', library: 'nav.library', settings: 'nav.settings',
    };
    const key = keys[segment];
    return key ? this.translations.t(key) : this.translations.t('learn.title');
  }
}
