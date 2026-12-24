import { NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import Question from '@/core/models/Question';
import Session from '@/core/models/Session';
import { getCurrentUser } from '@/lib/auth';
import { apiError, ApiError } from '@/lib/api-error';
import { rateLimit } from '@/lib/rate-limit';
import { retryStatuses } from '@/lib/session-rules';
import { publishedQuestions } from '@/lib/published';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Authentication required');
        const { id } = await params;
        if (!/^[a-f\d]{24}$/i.test(id)) throw new ApiError(400, 'Invalid session ID');
        const body = await req.text();
        const mode = body ? await Promise.resolve().then(() => JSON.parse(body)?.mode).catch(() => undefined) : 'all';
        if (mode !== 'all' && mode !== 'wrong' && mode !== 'skipped') throw new ApiError(400, 'Choose a valid retry mode');

        await dbConnect();
        const blocked = await rateLimit(`session-create:${user.userId}`, 20, 60_000);
        if (blocked) return blocked;
        const original = await Session.findOne({ _id: id, user_id: user.userId }).lean();
        if (!original) throw new ApiError(404, 'Session not found');
        if (original.status === 'IN_PROGRESS') throw new ApiError(409, 'Finish this session before retrying');
        const included = new Set(original.question_status
            .filter(row => retryStatuses(mode).includes(row.status))
            .map(row => row.question_id.toString()));
        const candidates = original.question_ids.filter(questionId => mode === 'all' || included.has(questionId.toString()));
        const live = await Question.find({ ...publishedQuestions, _id: { $in: candidates } }).select('_id').lean();
        const liveIds = new Set(live.map(question => question._id.toString()));
        const questionIds = candidates.filter(questionId => liveIds.has(questionId.toString()));
        if (!questionIds.length) throw new ApiError(422, 'No published questions are available for this retry');
        const timeLimit = original.type === 'QUICK_PRACTICE' ? 0
            : Math.max(1_000, Math.round(original.config.time_limit_ms * questionIds.length / original.question_ids.length));
        const now = new Date();
        const session = await Session.create({
            user_id: user.userId, type: original.type, retry_of: original._id,
            config: { ...original.config, question_count: questionIds.length, time_limit_ms: timeLimit },
            question_ids: questionIds,
            question_status: questionIds.map((question_id, index) => ({ question_id, status: 'NOT_ATTEMPTED', time_ms: 0, order: index + 1 })),
            started_at: now, question_entered_at: now, status: 'IN_PROGRESS',
        });
        return NextResponse.json({ success: true, sessionId: session._id });
    } catch (error) {
        return apiError(error);
    }
}
