import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import Attempt from '@/core/models/Attempt';
import { getCurrentUser } from '@/lib/auth';
import { ApiError, apiError } from '@/lib/api-error';
import { isQuestionId } from '@/lib/practice';
import { findPracticeQuestion } from '@/lib/practice-catalog';
import { issuePracticeToken, verifyPracticeToken } from '@/lib/practice-token';
import { getQuestionHint } from '@/lib/question-hint';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        const body = await req.json();
        if (body?.action !== 'hint' && body?.action !== 'solution') throw new ApiError(400, 'Invalid reveal request');
        await dbConnect();
        const [question, user] = await Promise.all([findPracticeQuestion(id), getCurrentUser()]);
        if (!question) throw new ApiError(404, 'Question not found');
        const questionId = String(question._id);
        const userId = user?.userId;

        if (body.action === 'hint') {
            const hint = getQuestionHint(question);
            if (!hint) throw new ApiError(404, 'No hint is available for this question');
            return NextResponse.json({ hint, hintToken: issuePracticeToken('hint', questionId, userId) });
        }

        const allowed = verifyPracticeToken(body.answerToken, 'answer', questionId, userId) ||
            (userId && isQuestionId(body.attemptId) && await Attempt.exists({
                _id: body.attemptId, user_id: userId, question_id: questionId, session_id: null,
                selected_option: { $ne: 'SKIPPED' },
            }));
        if (!allowed) throw new ApiError(403, 'Submit an answer to view the solution');
        return NextResponse.json({
            correctOption: question.correct_option,
            solution: question.solution?.trim() || null,
            solutionToken: issuePracticeToken('solution', questionId, userId),
        });
    } catch (error) { return apiError(error); }
}
