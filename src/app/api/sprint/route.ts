import { NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import Question from '@/core/models/Question';
import Session from '@/core/models/Session';
import { getCurrentUser } from '@/lib/auth';
import { apiError, ApiError } from '@/lib/api-error';
import { rateLimit } from '@/lib/rate-limit';
import { buildSprintPool, parseSprintConfig, sprintPool } from '@/lib/sprint-pool';

export async function GET(req: Request) {
    try {
        const subject = new URL(req.url).searchParams.get('subject');
        if (subject !== 'QUANT' && subject !== 'REASONING') throw new ApiError(400, 'Choose a valid subject');
        await dbConnect();
        const rows = await Question.aggregate([
            { $match: sprintPool(subject) },
            { $group: { _id: { pattern: '$pattern', year: '$source.year', difficulty: '$difficulty' }, count: { $sum: 1 } } },
            { $project: { _id: 0, pattern: '$_id.pattern', year: '$_id.year', difficulty: '$_id.difficulty', count: 1 } },
        ]);
        return NextResponse.json({ rows });
    } catch (error) {
        return apiError(error);
    }
}

export async function POST(req: Request) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Authentication required');
        const input = parseSprintConfig(await req.json().catch(() => null));
        await dbConnect();
        const blocked = await rateLimit(`session-create:${user.userId}`, 20, 60_000);
        if (blocked) return blocked;

        const questions = await Question.aggregate([
            { $match: buildSprintPool(input) },
            { $sample: { size: input.questionCount } },
            { $project: { _id: 1 } },
        ]);
        if (questions.length < input.questionCount) {
            throw new ApiError(422, `Only ${questions.length} questions match. Lower the question count or broaden the filters.`);
        }
        const now = new Date();
        const session = await Session.create({
            user_id: user.userId,
            type: 'SPRINT',
            config: {
                subject: input.subject,
                patterns: input.topics,
                difficulty: input.difficulty,
                difficulties: input.difficulties,
                years: input.years,
                question_count: input.questionCount,
                time_limit_ms: input.timeLimitSeconds * 1000,
                penalty: input.penalty,
            },
            question_ids: questions.map(question => question._id),
            question_status: questions.map((question, index) => ({
                question_id: question._id, status: 'NOT_ATTEMPTED', time_ms: 0, order: index + 1,
            })),
            started_at: now,
            question_entered_at: now,
            status: 'IN_PROGRESS',
        });
        return NextResponse.json({ success: true, sessionId: session._id });
    } catch (error) {
        return apiError(error);
    }
}
