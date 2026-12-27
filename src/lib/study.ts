export interface StudyCollectionItem {
    id: string;
    name: string;
    saved: boolean;
    size: number;
}

export interface StudyQuestionData {
    bookmarked: boolean;
    note: string;
    reviewDue: string | null;
    collections: StudyCollectionItem[];
}

export type StudyView = 'bookmarks' | 'notes' | 'due' | 'revision' | 'mistakes' | 'collection';

export interface StudyListItem {
    id: string;
    slug: string;
    number: number | null;
    text: string;
    pattern: string;
    subject: 'QUANT' | 'REASONING';
    difficulty: 'EASY' | 'MEDIUM' | 'HARD';
    source?: { exam?: string; year?: number };
    note: string;
    reviewDue: string | null;
}

export function nextReviewInterval(previous: number, remembered: boolean) {
    return remembered ? Math.min(30, Math.max(2, previous * 2)) : 1;
}
