import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import Attempt from '@/core/models/Attempt';
import { recordSessionAttempt } from '@/lib/session-service';
import { ApiError, apiError } from '@/lib/api-error';
import { getCurrentUser } from '@/lib/auth';
import { isQuestionId, questionNumber } from '@/lib/practice';
import { practiceAttempt, savePracticeAnswer } from '@/lib/practice-service';

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'Invalid attempt');
        const authUser = await getCurrentUser();
        if (body.sessionId) {
            if (!authUser) throw new ApiError(401, 'Authentication required');
            return NextResponse.json(await recordSessionAttempt(authUser.userId, body.sessionId, body.questionId, body.optionSelected));
        }
        await dbConnect();
        const attempt = await savePracticeAnswer(body, authUser?.userId);
        return NextResponse.json({ success: true, attempt });
    } catch (error) { return apiError(error); }
}

export async function GET(req: NextRequest) {
    try {
        const authUser = await getCurrentUser();
        if (!authUser) throw new ApiError(401, 'Authentication required');
        const { searchParams } = req.nextUrl;
        const questionId = searchParams.get('questionId');
        const limit = Math.min(questionNumber(searchParams.get('limit')) || 10, 50);
        if (questionId !== null && !isQuestionId(questionId)) throw new ApiError(400, 'Invalid question ID');

        await dbConnect();
        const attempts = await Attempt.find({
            user_id: authUser.userId,
            ...(questionId ? { question_id: questionId } : {}),
            ...(searchParams.get('mode') === 'practice' ? { session_id: null, selected_option: { $ne: 'SKIPPED' } } : {}),
        }).sort({ created_at: -1, _id: -1 }).limit(limit).lean();

        return NextResponse.json({
            success: true,
            data: attempts.map(attempt => ({
                ...practiceAttempt(attempt),
                question_id: attempt.question_id,
                created_at: attempt.created_at,
            })),
        });
    } catch (error) { return apiError(error); }
}
