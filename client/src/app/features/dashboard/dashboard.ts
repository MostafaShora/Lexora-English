import { Component } from '@angular/core';
import { inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideArrowRight,
  LucideAward,
  LucideBookOpen,
  LucideCheck,
  LucideClock3,
  LucideFlame,
  LucideChartNoAxesCombined,
  LucideGraduationCap,
  LucideMoreHorizontal,
  LucideRotateCcw,
  LucideTarget,
  LucideTrophy,
  LucideVolume2,
} from '@lucide/angular';
import {
  dashboardStats,
  recentActivity,
  weeklyProgress,
  wordOfTheDay,
} from '../../core/data/dashboard.mock';
import { TranslationService } from '../../core/i18n/translation.service';
import { DashboardStat, RecentActivity } from '../../core/models/dashboard.model';

@Component({
  selector: 'app-dashboard',
  imports: [
    RouterLink,
    LucideArrowRight,
    LucideAward,
    LucideBookOpen,
    LucideCheck,
    LucideClock3,
    LucideFlame,
    LucideChartNoAxesCombined,
    LucideGraduationCap,
    LucideMoreHorizontal,
    LucideRotateCcw,
    LucideTarget,
    LucideTrophy,
    LucideVolume2,
  ],
  templateUrl: './dashboard.html',
})
export class Dashboard {
  protected readonly translations = inject(TranslationService);
  protected readonly stats = dashboardStats;
  protected readonly word = wordOfTheDay;
  protected readonly week = weeklyProgress;
  protected readonly activity = recentActivity;
  protected readonly maxWeeklyValue = 40;

  protected statLabel(icon: string): string {
    const keys = {
      book: 'dashboard.wordsLearned',
      flame: 'dashboard.dayStreak',
      clock: 'dashboard.dueReview',
      target: 'dashboard.overallProgress',
    } as const;
    return this.translations.t(keys[icon as keyof typeof keys]);
  }

  protected statChange(stat: DashboardStat): string {
    if (stat.icon === 'flame') return `${this.translations.t('dashboard.personalBest')}: 18`;
    if (stat.icon === 'clock') return `6 ${this.translations.t('dashboard.moreThanYesterday')}`;
    if (stat.icon === 'target') return `+8% ${this.translations.t('dashboard.thisMonth')}`;
    return `+24 ${this.translations.t('dashboard.thisWeek')}`;
  }

  protected dayLabel(day: string): string {
    if (this.translations.language() === 'en') return day;
    const arabicDays: Record<string, string> = { Mon: 'الاثنين', Tue: 'الثلاثاء', Wed: 'الأربعاء', Thu: 'الخميس', Fri: 'الجمعة', Sat: 'السبت', Sun: 'الأحد' };
    return arabicDays[day] ?? day;
  }

  protected partOfSpeechLabel(): string {
    return this.translations.language() === 'ar' ? 'صفة' : 'adjective';
  }

  protected activityTitle(item: RecentActivity): string {
    if (this.translations.language() === 'en') return item.title;
    if (item.type === 'learned') return 'تعلمت كلمة «مرن»';
    if (item.type === 'reviewed') return 'راجعت 18 كلمة';
    return 'أكملت اختبار «السفر»';
  }

  protected activityDetail(item: RecentActivity): string {
    if (this.translations.language() === 'en') return item.detail;
    if (item.type === 'learned') return 'أضيفت إلى مفرداتك';
    if (item.type === 'reviewed') return 'دقة التذكر 82%';
    return 'حققت 9 من 10';
  }

  protected speakWord(): void {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(this.word.word);
    utterance.lang = 'en-US';
    window.speechSynthesis.speak(utterance);
  }
}
