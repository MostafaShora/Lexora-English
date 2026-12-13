import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideConstruction } from '@lucide/angular';

@Component({
  selector: 'app-feature-placeholder',
  imports: [RouterLink, LucideArrowLeft, LucideConstruction],
  template: `
    <section class="mx-auto max-w-[620px] px-6 py-[48px] text-center md:mt-[10vh]">
      <span class="mx-auto mb-5 grid h-[58px] w-[58px] place-items-center rounded-[18px] bg-[var(--color-primary-soft)] text-[var(--color-primary)]"><svg lucideConstruction [size]="28"></svg></span>
      <p class="text-xs font-bold uppercase tracking-[.12em] text-[var(--color-primary)]">Lexora</p>
      <h1 class="mb-3 mt-2 text-[clamp(28px,5vw,42px)] font-bold text-[var(--color-navy)]">{{ title }}</h1>
      <p class="text-[var(--color-muted)]">This feature is ready for the next implementation phase. Your learning dashboard remains available.</p>
      <a class="mx-auto mt-6 flex w-fit items-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 py-2.5 text-sm font-bold text-white" routerLink="/dashboard"><svg lucideArrowLeft [size]="16"></svg> Back to dashboard</a>
    </section>
  `,
})
export class FeaturePlaceholder {
  private readonly route = inject(ActivatedRoute);
  protected readonly title = this.getTitle();

  private getTitle(): string {
    const segment = this.route.snapshot.url.at(-1)?.path ?? 'Feature';
    const titles: Record<string, string> = {
      learn: 'Learn Words',
      review: 'Review',
      progress: 'Progress',
      library: 'Words Library',
      settings: 'Settings',
    };
    return titles[segment] ?? 'Feature';
  }
}
