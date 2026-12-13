import {
  DashboardStat,
  RecentActivity,
  WeeklyPoint,
  WordOfTheDay,
} from '../models/dashboard.model';

export const dashboardStats: DashboardStat[] = [
  { label: 'Words Learned', value: '1,284', change: '+24 this week', icon: 'book', tone: 'purple' },
  { label: 'Day Streak', value: '12', change: 'Personal best: 18', icon: 'flame', tone: 'orange' },
  { label: 'Due for Review', value: '36', change: '6 more than yesterday', icon: 'clock', tone: 'blue' },
  { label: 'Overall Progress', value: '68%', change: '+8% this month', icon: 'target', tone: 'green' },
];

export const wordOfTheDay: WordOfTheDay = {
  word: 'Resilient',
  phonetic: '/rɪˈzɪliənt/',
  partOfSpeech: 'adjective',
  arabicTranslation: 'مرن',
  definition: 'Able to recover quickly from difficulties or adapt well to change.',
  arabicDefinition: 'قادر على التعافي بسرعة من الصعوبات أو التكيف جيداً مع التغير.',
  example: 'She remained resilient despite the challenging circumstances.',
  exampleTranslation: 'ظلت مرنة رغم الظروف الصعبة.',
};

export const weeklyProgress: WeeklyPoint[] = [
  { day: 'Mon', words: 18, reviews: 12 },
  { day: 'Tue', words: 24, reviews: 16 },
  { day: 'Wed', words: 16, reviews: 20 },
  { day: 'Thu', words: 30, reviews: 18 },
  { day: 'Fri', words: 26, reviews: 24 },
  { day: 'Sat', words: 36, reviews: 28 },
  { day: 'Sun', words: 32, reviews: 22 },
];

export const recentActivity: RecentActivity[] = [
  { id: 1, title: 'Learned “Resilient”', detail: 'Added to your vocabulary', time: '12 min ago', type: 'learned' },
  { id: 2, title: 'Reviewed 18 words', detail: '82% recall accuracy', time: '1 hour ago', type: 'reviewed' },
  { id: 3, title: 'Completed “Travel” quiz', detail: 'Scored 9 out of 10', time: 'Yesterday', type: 'quiz' },
];
