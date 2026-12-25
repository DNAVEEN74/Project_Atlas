import { NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import Session from '@/core/models/Session';
import Question from '@/core/models/Question';
import Attempt from '@/core/models/Attempt';
import { getCurrentUser } from '@/lib/auth';
import { apiError, ApiError } from '@/lib/api-error';
import { sprintScore } from '@/lib/session-rules';
import { issuePracticeToken } from '@/lib/practice-token';
import { practiceQuestions } from '@/lib/practice-catalog';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Authentication required');
        const { id } = await params;
        if (!/^[a-f\d]{24}$/i.test(id)) throw new ApiError(400, 'Invalid session ID');
        await dbConnect();
        const session = await Session.findOne({ _id: id, user_id: user.userId }).lean();
        if (!session) throw new ApiError(404, 'Session not found');
        if (session.status === 'IN_PROGRESS') throw new ApiError(409, 'Finish the session before reviewing answers');
        const [questions, attempts, solutionQuestionIds] = await Promise.all([
            Question.find({ _id: { $in: session.question_ids } })
                .select('text image options correct_option solution difficulty subject pattern stats.avg_time_ms source').lean(),
            Attempt.find({ session_id: id, user_id: user.userId }).select('question_id selected_option is_correct time_ms').lean(),
            Question.distinct('_id', { ...practiceQuestions, _id: { $in: session.question_ids } }),
        ]);
        const solutionQuestions = new Set(solutionQuestionIds.map(String));
        const questionsById = new Map(questions.map(question => [question._id.toString(), question]));
        const rowsById = new Map(session.question_status.map(row => [row.question_id.toString(), row]));
        const attemptsById = new Map(attempts.map(attempt => [attempt.question_id.toString(), attempt]));
        const rows = session.question_ids.map((questionId, index) => {
            const question = questionsById.get(questionId.toString());
            const row = rowsById.get(questionId.toString());
            const attempt = attemptsById.get(questionId.toString());
            const selected = row?.selected_option ?? attempt?.selected_option;
            const status = row && row.status !== 'ANSWERED' ? row.status
                : selected === 'SKIPPED' ? 'SKIPPED'
                    : !selected ? 'NOT_ATTEMPTED' : attempt?.is_correct ? 'CORRECT' : 'INCORRECT';
            return {
                question_id: questionId.toString(), order: index + 1,
                text: question?.text ?? 'This question is unavailable.', image: question?.image,
                options: (question?.options ?? []).map(({ id, text, image }) => ({ id, text, image })),
                correct_option: question?.correct_option, solution: question?.solution,
                difficulty: question?.difficulty, pattern: question?.pattern, subject: question?.subject, year: question?.source?.year,
                status, selected_option: selected, flagged: Boolean(row?.flagged),
                time_ms: row?.time_ms ?? attempt?.time_ms ?? 0,
                average_time_ms: question?.stats?.avg_time_ms,
                solution_token: solutionQuestions.has(questionId.toString())
                    ? issuePracticeToken('solution', questionId.toString(), user.userId) : undefined,
            };
        });
        const filter = new URL(req.url).searchParams.get('filter');
        const filtered = filter && filter !== 'ALL' ? rows.filter(row => row.status === filter) : rows;
        return NextResponse.json({
            success: true,
            review: {
                session_id: id, total_questions: filtered.length, config: session.config, stats: session.stats,
                topic_performance: session.topic_performance, expired: session.expired, status: session.status,
                score: sprintScore(rows.filter(row => row.status === 'CORRECT').length, rows.filter(row => row.status === 'INCORRECT').length, rows.length, session.config.penalty),
                questions: filtered,
            },
        });
    } catch (error) {
        return apiError(error);
    }
}
