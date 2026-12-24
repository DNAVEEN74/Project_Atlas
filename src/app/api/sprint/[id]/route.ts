
import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/core/db/connect";
import Session from "@/core/models/Session";
import Question from "@/core/models/Question";
import Attempt from "@/core/models/Attempt";
import { getCurrentUser } from "@/lib/auth";
import { loadSprintPlayer } from '@/lib/sprint-player';
import { sessionExpired } from '@/lib/session-rules';
import { finishSession, updateSprintProgress } from '@/lib/session-service';
import { apiError, ApiError } from '@/lib/api-error';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Authentication required');
        const { id } = await params;
        const body = await req.json().catch(() => null);
        if (!body || (body.flagged === undefined && body.navigate !== true) ||
            (body.flagged !== undefined && typeof body.flagged !== 'boolean') ||
            (body.navigate !== undefined && typeof body.navigate !== 'boolean')) {
            throw new ApiError(400, 'Invalid sprint update');
        }
        return NextResponse.json(await updateSprintProgress(user.userId, id, body.question_id, {
            flagged: body.flagged, navigate: body.navigate,
        }));
    } catch (error) {
        return apiError(error);
    }
}

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        await dbConnect();
        const user = await getCurrentUser();
        if (!user) {
            return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
        }

        const { id: sessionId } = await params;
        if (!/^[a-f\d]{24}$/i.test(sessionId)) throw new ApiError(400, 'Invalid session ID');

        // Fetch Session
        const session = await Session.findOne({ _id: sessionId, user_id: user.userId })
            .select('user_id config status current_index started_at question_entered_at total_time_ms question_ids question_status attempt_ids expired type')
            .lean();

        if (!session) {
            return NextResponse.json({ success: false, error: "Session not found" }, { status: 404 });
        }

        if (session.type === 'SPRINT') {
            if (session.status !== 'IN_PROGRESS') return NextResponse.json({ success: true, status: session.status });
            if (sessionExpired(session)) {
                return NextResponse.json(await finishSession(user.userId, sessionId, 'timeout'));
            }
            return NextResponse.json({ success: true, session: await loadSprintPlayer(session) });
        }

        // Fetch Questions
        const questions = await Question.find({ _id: { $in: session.question_ids } })
            .select('text image options difficulty subject pattern is_live question_number')
            .lean();

        // Sort questions to match the order in session.question_ids
        // question_ids in session preserves the randomized order
        const questionsMap = new Map(questions.map(q => [q._id.toString(), q]));
        const orderedQuestions = session.question_ids
            .map((id: any) => questionsMap.get(id.toString()))
            .filter((q): q is any => !!q) // Type guard
            .map(q => ({
                ...q,
                id: q._id,
                _id: undefined // Cleanup for cleaner frontend usage
            }));

        // Fetch Attempts (for restoring selection state if needed)
        const attempts = await Attempt.find({ session_id: sessionId, user_id: user.userId })
            .select('question_id selected_option is_correct time_ms')
            .lean();

        return NextResponse.json({
            success: true,
            session: {
                ...session,
                questions: orderedQuestions, // Populate questions in order
                attempts
            }
        });

    } catch (error) {
        return apiError(error);
    }
}
