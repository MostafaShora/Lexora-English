export type DifficultyLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export type WordCategory = 'Daily Life' | 'Education' | 'Technology' | 'Business' | 'Communication' | 'Travel';
export type LearningStatus = 'learned' | 'saved' | 'new';

export interface VocabularyWord {
  id: number;
  word: string;
  phonetic: string;
  partOfSpeechEn: string;
  partOfSpeechAr: string;
  arabicTranslation: string;
  definition: string;
  arabicDefinition: string;
  explanation: string;
  arabicExplanation: string;
  examples: Array<{ en: string; ar: string }>;
  synonyms: string[];
  antonyms: string[];
  difficulty: DifficultyLevel;
  categoryEn: WordCategory;
  categoryAr: string;
}
