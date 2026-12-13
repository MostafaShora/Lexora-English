import { Component } from '@angular/core';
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
  protected readonly stats = dashboardStats;
  protected readonly word = wordOfTheDay;
  protected readonly week = weeklyProgress;
  protected readonly activity = recentActivity;
  protected readonly maxWeeklyValue = 40;

  protected speakWord(): void {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(this.word.word);
    utterance.lang = 'en-US';
    window.speechSynthesis.speak(utterance);
  }
}
