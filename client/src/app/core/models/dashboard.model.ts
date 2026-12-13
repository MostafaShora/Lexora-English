export interface DashboardStat {
  label: string;
  value: string;
  change: string;
  icon: 'book' | 'flame' | 'clock' | 'target';
  tone: 'purple' | 'orange' | 'blue' | 'green';
}

export interface WordOfTheDay {
  word: string;
  phonetic: string;
  partOfSpeech: 'adjective';
  arabicTranslation: string;
  definition: string;
  arabicDefinition: string;
  example: string;
  exampleTranslation: string;
}

export interface WeeklyPoint {
  day: string;
  words: number;
  reviews: number;
}

export interface RecentActivity {
  id: number;
  title: string;
  detail: string;
  time: string;
  type: 'learned' | 'reviewed' | 'quiz';
}
