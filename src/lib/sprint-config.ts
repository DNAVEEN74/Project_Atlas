
export const DIFFICULTY_CONFIG = {
    EASY: { label: 'Easy', timePerQ: 40 },
    MEDIUM: { label: 'Medium', timePerQ: 30 },
    HARD: { label: 'Hard', timePerQ: 25 },
    MIXED: { label: 'Mixed', timePerQ: 30 }
} as const;

export type Difficulty = keyof typeof DIFFICULTY_CONFIG;
export const SPRINT_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;
export const MAX_SPRINT_QUESTIONS = 50;
export const MAX_SPRINT_SECONDS = 60 * 60;
export const MAX_SPRINT_PENALTY = 2;

export type SprintDifficulty = typeof SPRINT_DIFFICULTIES[number];
export type SprintSubject = 'QUANT' | 'REASONING';

export type SprintCatalogRow = {
    pattern: string;
    year: number;
    difficulty: SprintDifficulty;
    count: number;
};
