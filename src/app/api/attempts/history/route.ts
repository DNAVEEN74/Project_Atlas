import { NextRequest, NextResponse } from 'next/server';
import type { QueryFilter } from 'mongoose';
import dbConnect from '@/core/db/connect';
import Attempt, { type IAttempt } from '@/core/models/Attempt';
import Question from '@/core/models/Question';
import { getCurrentUser } from '@/lib/auth';
import { ApiError, apiError } from '@/lib/api-error';
import { parsePracticeFilters, questionNumber } from '@/lib/practice';
import { duplicateQuestionNumbers, practiceQuestions, questionSlug } from '@/lib/practice-catalog';

export async function GET(req: NextRequest) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Sign in to see your attempt history');
        await dbConnect();
        const params = req.nextUrl.searchParams;
        const limit = Math.min(questionNumber(params.get('limit')) || 20, 50);
        const offset = Math.min(questionNumber(params.get('offset')) || 0, 1_000_000);
        const subject = params.get('subject');
        const status = params.get('status');
        const filters = parsePracticeFilters(params);
        const query: QueryFilter<IAttempt> = { user_id: user.userId };
        if (subject === 'QUANT' || subject === 'REASONING') query.subject = subject;
        if (filters.topics.length) query.pattern = { $in: filters.topics };
        if (filters.difficulty) query.difficulty = filters.difficulty;
        if (status === 'correct' || status === 'wrong') {
            query.selected_option = { $ne: 'SKIPPED' };
            query.is_correct = status === 'correct';
        } else if (status === 'skipped') query.selected_option = 'SKIPPED';
        const [attempts, total] = await Promise.all([
            Attempt.find(query).sort({ created_at: -1, _id: -1 }).skip(offset).limit(limit).lean(),
            Attempt.countDocuments(query),
        ]);
        const questions = await Question.find({
            ...practiceQuestions, _id: { $in: attempts.map(attempt => attempt.question_id) },
        }).select('text question_number').lean();
        const originals = new Map(questions.map(question => [String(question._id), question]));
        const duplicates = await duplicateQuestionNumbers(questions.map(question => question.question_number));

        return NextResponse.json({
            data: attempts.map(attempt => {
                const question = originals.get(String(attempt.question_id));
                return {
                    id: attempt._id,
                    questionId: question?._id,
                    slug: question ? questionSlug(question, duplicates) : null,
                    number: questionNumber(question?.question_number),
                    questionTitle: question ? question.text || 'Diagram question' : 'Question unavailable',
                    difficulty: attempt.difficulty,
                    isCorrect: attempt.is_correct,
                    assisted: Boolean(attempt.is_assisted),
                    retry: Boolean(attempt.is_retry),
                    optionSelected: attempt.selected_option,
                    timeMs: attempt.time_ms,
                    createdAt: attempt.created_at,
                    subject: attempt.subject,
                    pattern: attempt.pattern,
                };
            }),
            pagination: { total, page: Math.floor(offset / limit) + 1, totalPages: Math.ceil(total / limit) },
        });
    } catch (error) { return apiError(error); }
}
