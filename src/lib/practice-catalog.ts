import type { QueryFilter, Types } from 'mongoose';
import dbConnect from '@/core/db/connect';
import Question, { type IQuestion } from '@/core/models/Question';
import Attempt from '@/core/models/Attempt';
import Bookmark from '@/core/models/Bookmark';
import { publishedQuestions, sscCglExam } from './published';
import { escapeSearch, isQuestionId, parsePracticeFilters, questionNumber, type PracticeListItem } from './practice';
import { getPatternCode } from './topicMapping';

export const practiceQuestions = {
    ...publishedQuestions,
    subject: { $in: ['QUANT', 'REASONING'] },
    'source.exam': sscCglExam,
};
export const catalogOrder = { question_number: 1, _id: 1 } as const;

export async function findPracticeQuestion(id: string) {
    if (isQuestionId(id)) return Question.findOne({ ...practiceQuestions, _id: id }).lean();
    const number = questionNumber(id);
    if (!number) return null;
    const matches = await Question.find({ ...practiceQuestions, question_number: number }).limit(2).lean();
    return matches.length === 1 ? matches[0] : null;
}

export async function duplicateQuestionNumbers(numbers: (number | undefined)[]) {
    const numeric = [...new Set(numbers.flatMap(value => questionNumber(value) ?? []))];
    if (!numeric.length) return new Set<number>();
    const duplicates = await Question.aggregate<{ _id: number }>([
        { $match: { ...practiceQuestions, question_number: { $in: numeric } } },
        { $group: { _id: '$question_number', count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } },
    ]);
    return new Set(duplicates.map(row => row._id));
}

export function questionSlug(question: { _id: Types.ObjectId; question_number?: number }, duplicates: Set<number>) {
    const number = questionNumber(question.question_number);
    return number && !duplicates.has(number) ? String(number) : question._id.toString();
}

export async function catalogFilter(params: URLSearchParams, userId?: string) {
    const filters = parsePracticeFilters(params);
    const filter: QueryFilter<IQuestion> = { ...practiceQuestions };
    if (filters.subject) filter.subject = filters.subject;
    if (filters.difficulty) filter.difficulty = filters.difficulty;
    if (filters.topics.length) filter.pattern = { $in: filters.topics };
    if (filters.year) filter['source.year'] = filters.year;
    if (filters.search) {
        const number = questionNumber(filters.search.replace(/^#/, ''));
        const search = new RegExp(escapeSearch(filters.search), 'i');
        const pattern = getPatternCode(filters.search);
        filter.$or = number
            ? [{ question_number: number }]
            : [{ text: search }, { topic: search }, ...(pattern ? [{ pattern: new RegExp(escapeSearch(pattern), 'i') }] : [])];
    }
    if (!userId) {
        if (filters.status && !['unanswered', 'unattempted'].includes(filters.status)) filter._id = { $in: [] };
        return filter;
    }

    if (filters.status === 'bookmarked') {
        filter._id = { $in: await Bookmark.find({ user_id: userId }).distinct('question_id') };
    } else if (filters.status === 'correct') {
        filter._id = { $in: await Attempt.find({ user_id: userId, is_correct: true }).distinct('question_id') };
    } else if (filters.status === 'wrong') {
        const [solved, attempted] = await Promise.all([
            Attempt.find({ user_id: userId, is_correct: true }).distinct('question_id'),
            Attempt.find({ user_id: userId, selected_option: { $ne: 'SKIPPED' } }).distinct('question_id'),
        ]);
        const solvedIds = new Set(solved.map(String));
        filter._id = { $in: attempted.filter(id => !solvedIds.has(String(id))) };
    } else if (filters.status === 'unanswered' || filters.status === 'unattempted') {
        filter._id = { $nin: await Attempt.find({ user_id: userId, selected_option: { $ne: 'SKIPPED' } }).distinct('question_id') };
    }
    return filter;
}

export async function catalogPage(params: URLSearchParams, userId?: string) {
    await dbConnect();
    const filter = await catalogFilter(params, userId);
    const limit = Math.min(questionNumber(params.get('limit')) ?? 20, 50);
    const total = await Question.countDocuments(filter);
    const totalPages = Math.ceil(total / limit);
    const page = Math.min(questionNumber(params.get('page')) ?? 1, Math.max(1, totalPages));
    const questions = await Question.find(filter)
        .sort(catalogOrder)
        .select('text pattern topic difficulty subject source.year question_number')
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();
    const ids = questions.map(question => question._id);
    const [duplicates, attempts, bookmarks] = await Promise.all([
        duplicateQuestionNumbers(questions.map(question => question.question_number)),
        userId && ids.length ? Attempt.find({ user_id: userId, question_id: { $in: ids }, selected_option: { $ne: 'SKIPPED' } }).select('question_id is_correct').lean() : [],
        userId && ids.length ? Bookmark.find({ user_id: userId, question_id: { $in: ids } }).distinct('question_id') : [],
    ]);
    const correct = new Set(attempts.filter(attempt => attempt.is_correct).map(attempt => String(attempt.question_id)));
    const attempted = new Set(attempts.map(attempt => String(attempt.question_id)));
    const saved = new Set(bookmarks.map(String));
    const data: PracticeListItem[] = questions.map(question => {
        const id = String(question._id);
        return {
            id,
            slug: questionSlug(question, duplicates),
            questionNumber: questionNumber(question.question_number),
            title: question.text,
            pattern: question.pattern,
            topic: question.topic,
            subject: question.subject,
            year: question.source.year,
            difficulty: question.difficulty,
            status: correct.has(id) ? 'correct' : attempted.has(id) ? 'wrong' : 'unattempted',
            bookmarked: saved.has(id),
        };
    });
    return { data, pagination: { page, total, totalPages, limit } };
}
