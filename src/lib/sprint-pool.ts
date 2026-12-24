import { z } from 'zod';
import { ApiError } from './api-error';
import { publishedQuestions, sscCglExam } from './published';
import { DIFFICULTY_CONFIG, MAX_SPRINT_PENALTY, MAX_SPRINT_QUESTIONS, MAX_SPRINT_SECONDS, SPRINT_DIFFICULTIES, type SprintSubject } from './sprint-config';
import { getPatternCode, TOPIC_TO_PATTERN_CODE } from './topicMapping';

const inputSchema = z.object({
    subject: z.enum(['QUANT', 'REASONING']),
    topics: z.array(z.string().trim().min(1).max(100)).max(100).default([]),
    years: z.array(z.number().int().min(1900).max(2100)).max(100).default([]),
    difficulty: z.enum(['EASY', 'MEDIUM', 'HARD', 'MIXED']).default('MIXED'),
    difficulties: z.array(z.enum(SPRINT_DIFFICULTIES)).min(1).max(3).optional(),
    questionCount: z.number().int().min(1).max(MAX_SPRINT_QUESTIONS),
    timeLimitSeconds: z.number().int().min(1).max(MAX_SPRINT_SECONDS).optional(),
    penalty: z.number().min(0).max(MAX_SPRINT_PENALTY).optional(),
});

export function parseSprintConfig(input: unknown) {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) throw new ApiError(400, 'Choose valid sprint filters, a question count from 1–50, a duration up to 60 minutes and a penalty from 0–2.');
    const value = parsed.data;
    const difficulties = [...new Set(value.difficulties ?? (value.difficulty === 'MIXED' ? SPRINT_DIFFICULTIES : [value.difficulty]))];
    const difficulty = difficulties.length === 1 ? difficulties[0] : 'MIXED';
    return {
        ...value,
        topics: value.topics.some(topic => topic.toUpperCase() === 'ALL') ? [] : [...new Set(value.topics)],
        years: [...new Set(value.years)],
        difficulties,
        difficulty: difficulty as keyof typeof DIFFICULTY_CONFIG,
        timeLimitSeconds: value.timeLimitSeconds ?? value.questionCount * DIFFICULTY_CONFIG[difficulty].timePerQ,
        penalty: Math.round((value.penalty ?? 0) * 100) / 100,
    };
}

export function sprintPool(subject: SprintSubject) {
    return { ...publishedQuestions, subject, 'source.exam': sscCglExam };
}

export function buildSprintPool(input: ReturnType<typeof parseSprintConfig>) {
    const codes = new Set(input.topics.map(getPatternCode));
    const patterns = [...new Set([
        ...input.topics,
        ...codes,
        ...Object.entries(TOPIC_TO_PATTERN_CODE).filter(([, code]) => codes.has(code)).map(([topic]) => topic),
    ])];
    return {
        ...sprintPool(input.subject),
        ...(patterns.length ? { pattern: { $in: patterns } } : {}),
        ...(input.years.length ? { 'source.year': { $in: input.years } } : {}),
        ...(input.difficulties.length < SPRINT_DIFFICULTIES.length ? { difficulty: { $in: input.difficulties } } : {}),
    };
}
