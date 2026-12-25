import { getQuestionHint } from '@/lib/question-hint';

export function isQuestionId(value: unknown): value is string {
    return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
}

export function questionNumber(value: unknown) {
    if (typeof value === 'string' && !/^\d{1,15}$/.test(value)) return null;
    if (typeof value !== 'string' && typeof value !== 'number') return null;
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 ? number : null;
}

export function escapeSearch(value: string) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parsePracticeFilters(params: URLSearchParams) {
    const subject = params.get('section');
    const difficulty = params.get('difficulty');
    const year = params.get('year');
    const status = params.get('filter');
    return {
        subject: subject === 'QUANT' || subject === 'REASONING' ? subject : undefined,
        difficulty: difficulty && ['EASY', 'MEDIUM', 'HARD'].includes(difficulty) ? difficulty : undefined,
        year: year && /^20\d{2}$/.test(year) ? Number(year) : undefined,
        topics: [...new Set(params.getAll('pattern').filter(topic => /^[a-z\d_]{1,80}$/.test(topic)))].slice(0, 30),
        status: status && ['bookmarked', 'correct', 'wrong', 'unanswered', 'unattempted'].includes(status) ? status : undefined,
        search: (params.get('query') || '').trim().slice(0, 120),
    };
}

export function practiceDate(now = Date.now()) {
    return new Date(now).toISOString().slice(0, 10);
}

export function practiceTime(value: unknown) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(Math.round(value), 86_400_000) : 0;
}

export type PracticeStatus = 'correct' | 'wrong' | 'unattempted';

export interface PracticeQuestion {
    id: string;
    slug: string;
    number: number | null;
    text: string;
    image?: string;
    options: { id: string; text: string; image?: string }[];
    pattern: string;
    topic?: string;
    subject: 'QUANT' | 'REASONING';
    difficulty: 'EASY' | 'MEDIUM' | 'HARD';
    source: { exam: string; year: number; shift: string };
    hasHint: boolean;
}

export interface PracticeListItem {
    id: string;
    slug: string;
    questionNumber: number | null;
    title: string;
    pattern: string;
    topic?: string;
    subject: PracticeQuestion['subject'];
    difficulty: PracticeQuestion['difficulty'];
    year: number;
    status: PracticeStatus;
    bookmarked: boolean;
}

export interface PracticeAttempt {
    id?: string;
    option_selected: string;
    is_correct: boolean;
    is_assisted: boolean;
    is_retry: boolean;
    time_ms: number;
    answerToken?: string;
}

export function publicQuestion(question: {
    _id: { toString(): string };
    question_number?: number;
    text: string;
    image?: string;
    options: PracticeQuestion['options'];
    pattern: string;
    topic?: string;
    subject: PracticeQuestion['subject'];
    difficulty: PracticeQuestion['difficulty'];
    source: PracticeQuestion['source'];
    hint?: string;
}, slug: string): PracticeQuestion {
    return {
        id: question._id.toString(),
        slug,
        number: questionNumber(question.question_number),
        text: question.text,
        image: question.image,
        options: question.options.map(({ id, text, image }) => ({ id, text, image })),
        pattern: question.pattern,
        topic: question.topic,
        subject: question.subject,
        difficulty: question.difficulty,
        source: { exam: question.source.exam, year: question.source.year, shift: question.source.shift },
        hasHint: Boolean(getQuestionHint(question)),
    };
}
