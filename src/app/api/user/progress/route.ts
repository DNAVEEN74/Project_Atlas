import { NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import Attempt from '@/core/models/Attempt';
import Bookmark from '@/core/models/Bookmark';
import Question from '@/core/models/Question';
import Session from '@/core/models/Session';
import { getCurrentUser } from '@/lib/auth';
import { apiError, ApiError } from '@/lib/api-error';
import { normalizeSection } from '@/lib/dashboard-metrics';
import { practiceQuestions } from '@/lib/practice-catalog';

type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
const levels = ['EASY', 'MEDIUM', 'HARD'] as const;

export async function GET(req: Request) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Authentication required');
        await dbConnect();
        const section = normalizeSection(new URL(req.url).searchParams.get('section'));
        const subject = section === 'ALL' ? {} : { subject: section };
        const excludedSprints = await Session.distinct('_id', { user_id: user.userId, type: 'SPRINT', status: { $ne: 'COMPLETED' } });
        const [attempts, bookmarkDocs, totals] = await Promise.all([
            Attempt.find({ user_id: user.userId, selected_option: { $ne: 'SKIPPED' }, session_id: { $nin: excludedSprints }, ...subject })
                .select('question_id difficulty is_correct is_retry is_assisted').lean(),
            Bookmark.find({ user_id: user.userId }).select('question_id').lean(),
            Question.aggregate<{ _id: Difficulty; count: number }>([
                { $match: { ...practiceQuestions, ...subject } },
                { $group: { _id: '$difficulty', count: { $sum: 1 } } },
            ]),
        ]);
        const correct = new Map<string, Difficulty>();
        const answered = new Set<string>();
        const attemptTypes = { first: 0, retry: 0, assisted: 0 };
        for (const row of attempts) {
            const id = row.question_id.toString();
            answered.add(id);
            if (row.is_correct) correct.set(id, row.difficulty);
            attemptTypes[row.is_assisted ? 'assisted' : row.is_retry ? 'retry' : 'first']++;
        }
        const solvedCorrect = [...correct.keys()];
        const solvedWrong = [...answered].filter(id => !correct.has(id));
        const bookmarks = bookmarkDocs.map(row => row.question_id.toString());
        return NextResponse.json({
            success: true,
            data: {
                solvedCorrect, solvedWrong, bookmarks, attemptTypes,
                stats: {
                    totalAttempted: answered.size, totalCorrect: solvedCorrect.length, totalWrong: solvedWrong.length,
                    accuracy: answered.size ? Math.round(solvedCorrect.length / answered.size * 100) : 0, bookmarkedCount: bookmarks.length,
                },
                difficultyBreakdown: Object.fromEntries(levels.map(level => [level, { solved: [...correct.values()].filter(difficulty => difficulty === level).length }])),
                totalsByDifficulty: { ...Object.fromEntries(levels.map(level => [level, totals.find(row => row._id === level)?.count ?? 0])), ALL: totals.reduce((sum, row) => sum + row.count, 0) },
            },
        });
    } catch (error) {
        return apiError(error);
    }
}
