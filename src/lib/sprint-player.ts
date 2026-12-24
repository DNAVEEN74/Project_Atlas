import Attempt from '@/core/models/Attempt';
import Question from '@/core/models/Question';
import { type ISession } from '@/core/models/Session';

export type SprintQuestion = {
    id: string;
    text: string;
    image?: string;
    pattern?: string;
    available: boolean;
    options: { id: string; text: string; image?: string }[];
};

export type SprintProgress = {
    question_id: string;
    selected_option?: string;
    flagged: boolean;
    time_ms: number;
};

export type SprintPlayerState = {
    id: string;
    config: ISession['config'];
    current_index: number;
    server_now: number;
    deadline: number;
    question_entered_at: number;
    questions: SprintQuestion[];
    progress: SprintProgress[];
};

export async function loadSprintPlayer(session: Pick<ISession, 'config' | 'question_ids' | 'question_status' | 'current_index' | 'started_at' | 'question_entered_at' | 'total_time_ms' | 'user_id' | '_id'>): Promise<SprintPlayerState> {
    const [questions, attempts] = await Promise.all([
        Question.find({ _id: { $in: session.question_ids } }).select('text image options pattern').lean(),
        Attempt.find({ session_id: session._id, user_id: session.user_id }).select('question_id selected_option time_ms').lean(),
    ]);
    const questionMap = new Map(questions.map(question => [question._id.toString(), question]));
    const legacy = new Map(attempts.map(attempt => [attempt.question_id.toString(), attempt]));
    const progress = new Map(session.question_status.map(row => [row.question_id.toString(), row]));
    return {
        id: String(session._id),
        config: session.config,
        current_index: Math.min(session.current_index, Math.max(0, session.question_ids.length - 1)),
        server_now: Date.now(),
        deadline: session.started_at.getTime() + session.config.time_limit_ms,
        question_entered_at: session.question_entered_at?.getTime()
            ?? session.started_at.getTime() + (session.total_time_ms || 0),
        questions: session.question_ids.map(questionId => {
            const id = questionId.toString();
            const question = questionMap.get(id);
            return {
                id, available: Boolean(question), text: question?.text ?? 'This question is unavailable.',
                image: question?.image,
                pattern: question?.pattern,
                options: (question?.options ?? []).map(({ id, text, image }) => ({ id, text, image })),
            };
        }),
        progress: session.question_ids.map(questionId => {
            const id = questionId.toString();
            const row = progress.get(id);
            const attempt = legacy.get(id);
            return { question_id: id, selected_option: row?.selected_option ?? attempt?.selected_option, flagged: Boolean(row?.flagged), time_ms: row?.time_ms ?? attempt?.time_ms ?? 0 };
        }),
    };
}
