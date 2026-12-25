
import React from 'react';
import { redirect } from 'next/navigation';
import mongoose from 'mongoose';
import dbConnect from '@/core/db/connect';
import Session from '@/core/models/Session';
import Question from '@/core/models/Question';
import { getCurrentUser } from '@/lib/auth';
import { finishSession } from '@/lib/session-service';
import { sessionExpired } from '@/lib/session-rules';
import SprintClient, { type QuickPracticeQuestion } from './SprintClient';
import SprintPlayer from './SprintPlayer';
import { loadSprintPlayer } from '@/lib/sprint-player';

interface PageProps {
    params: Promise<{ id: string }>;
}

export default async function SprintSessionPage({ params }: PageProps) {
    const user = await getCurrentUser();
    if (!user) {
        redirect('/login');
    }

    await dbConnect();
    const { id: sessionId } = await params;

    // Validate that sessionId is a valid MongoDB ObjectId (prevents CastError for routes like /sprint/setup)
    if (!mongoose.Types.ObjectId.isValid(sessionId)) {
        redirect('/sprint');
    }

    // Fetch Session
    const session = await Session.findOne({ _id: sessionId, user_id: user.userId }).lean();

    if (!session) {
        redirect('/sprint'); // Session not found
    }

    if (session.status === 'IN_PROGRESS' && (sessionExpired(session) || (session.type === 'QUICK_PRACTICE' && session.current_index >= session.question_ids.length))) {
        await finishSession(user.userId, sessionId, sessionExpired(session) ? 'timeout' : 'complete');
        redirect(`/sprint/${sessionId}/summary`);
    }

    if (session.status === 'COMPLETED' || session.status === 'ABANDONED') {
        redirect(`/sprint/${sessionId}/summary`);
    }

    if (session.type === 'SPRINT') return <SprintPlayer initial={await loadSprintPlayer(session)} />;

    const questions = await Question.find({ _id: { $in: session.question_ids } }).select('text image options subject difficulty pattern').lean();
    const questionsMap = new Map(questions.map(q => [q._id.toString(), q]));
    const orderedQuestions: QuickPracticeQuestion[] = session.question_ids.map(questionId => {
        const id = questionId.toString();
        const question = questionsMap.get(id);
        if (!question) return { id, text: 'This question is unavailable.', options: [], subject: session.config.subject, difficulty: 'MEDIUM', pattern: '' };
        return {
            id, text: question.text, image: question.image, subject: question.subject,
            difficulty: question.difficulty, pattern: question.pattern,
            options: question.options.map(({ id, text, image }) => ({ id, text, image })),
        };
    });
    return (
        <SprintClient
            session={{
                _id: sessionId, started_at: session.started_at.toISOString(), current_index: session.current_index,
                expired: session.expired, config: { time_limit_ms: session.config.time_limit_ms },
            }}
            questions={orderedQuestions}
        />
    );
}
