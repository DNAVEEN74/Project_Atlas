import mongoose from 'mongoose';
import dbConnect from '@/core/db/connect';
import Session, { type ISession } from '@/core/models/Session';
import Attempt from '@/core/models/Attempt';
import Question from '@/core/models/Question';
import User from '@/core/models/User';
import DailyActivity from '@/core/models/DailyActivity';
import { ApiError } from './api-error';
import { sessionExpired, summarizeAttempts, summarizeSprint, type SprintResultRow } from './session-rules';

function validId(id: string) {
    if (typeof id !== 'string' || !/^[a-f\d]{24}$/i.test(id)) throw new ApiError(400, 'Invalid session or question ID');
}

function sprintRows(session: ISession) {
    if (!session.question_status.length) {
        session.question_status = session.question_ids.map((question_id, index) => ({
            question_id, status: 'NOT_ATTEMPTED', time_ms: 0, order: index + 1,
        }));
    }
    return session.question_status;
}

function closeQuestionClock(session: ISession, now: number) {
    const entered = session.question_entered_at?.getTime()
        ?? session.started_at.getTime() + (session.total_time_ms || 0);
    const currentId = session.question_ids[session.current_index]?.toString();
    const current = sprintRows(session).find(row => row.question_id.toString() === currentId);
    if (current) current.time_ms += Math.max(0, now - entered);
    session.question_entered_at = new Date(now);
}

type SprintUpdate = { selected?: string; flagged?: boolean; navigate?: boolean };

async function saveSprintUpdate(session: ISession, questionId: string, update: SprintUpdate, tx: mongoose.ClientSession) {
    if (session.status !== 'IN_PROGRESS') throw new ApiError(409, 'Session is no longer active');
    const now = Date.now();
    if (sessionExpired(session, now)) throw new ApiError(410, 'Session time has expired');
    const index = session.question_ids.findIndex(q => q.toString() === questionId);
    if (index < 0) throw new ApiError(400, 'Question does not belong to this session');
    const row = sprintRows(session).find(item => item.question_id.toString() === questionId);
    if (!row) throw new ApiError(404, 'Question progress is unavailable');

    if (update.selected !== undefined) {
        if (update.selected !== 'SKIPPED') {
            const question = await Question.findById(questionId).select('options').session(tx);
            if (!question) throw new ApiError(404, 'Question not found');
            if (!question.options.some(option => option.id === update.selected)) throw new ApiError(400, 'Invalid answer option');
        }
        row.selected_option = update.selected;
        row.status = update.selected === 'SKIPPED' ? 'SKIPPED' : 'ANSWERED';
    }
    if (update.flagged !== undefined) row.flagged = update.flagged;
    if (update.navigate || !session.question_entered_at || update.selected !== undefined) {
        closeQuestionClock(session, now);
        if (update.navigate) session.current_index = index;
    }
    await session.save({ session: tx });
    return {
        success: true,
        current_index: session.current_index,
        question_entered_at: session.question_entered_at?.getTime(),
        progress: sprintRows(session).map(item => ({
            question_id: item.question_id.toString(),
            time_ms: item.time_ms,
            flagged: Boolean(item.flagged),
            selected_option: item.selected_option,
        })),
    };
}

export async function updateSprintProgress(userId: string, id: string, questionId: string, update: SprintUpdate) {
    validId(id);
    validId(questionId);
    await dbConnect();
    return mongoose.connection.transaction(async tx => {
        const session = await Session.findOne({ _id: id, user_id: userId, type: 'SPRINT' }).session(tx);
        if (!session || session.type !== 'SPRINT') throw new ApiError(404, 'Sprint not found');
        return saveSprintUpdate(session, questionId, update, tx);
    });
}

export async function recordSessionAttempt(userId: string, id: string, questionId: string, selected: string) {
    validId(id); validId(questionId);
    await dbConnect();
    return mongoose.connection.transaction(async tx => {
        const session = await Session.findOne({ _id: id, user_id: userId }).session(tx);
        if (!session) throw new ApiError(404, 'Session not found');
        if (session.type === 'SPRINT') return saveSprintUpdate(session, questionId, { selected }, tx);
        const index = session.question_ids.findIndex(q => q.toString() === questionId);
        if (index < 0) throw new ApiError(400, 'Question does not belong to this session');
        const existing = await Attempt.findOne({ session_id: id, question_id: questionId, user_id: userId }).session(tx);
        if (existing) {
            if (existing.selected_option !== selected) throw new ApiError(409, 'This question has already been answered');
            return { success: true, is_correct: existing.is_correct, attempt_id: existing._id, current_index: session.current_index };
        }
        if (session.status !== 'IN_PROGRESS') throw new ApiError(409, 'Session is no longer active');
        if (sessionExpired(session)) throw new ApiError(410, 'Session time has expired');
        if (index !== session.current_index) throw new ApiError(409, 'Refresh the session to continue from your saved progress');
        const question = await Question.findById(questionId).session(tx);
        if (!question) throw new ApiError(404, 'Question not found');
        if (selected !== 'SKIPPED' && !question.options.some(o => o.id === selected)) throw new ApiError(400, 'Invalid answer option');
        const isCorrect = selected !== 'SKIPPED' && selected === question.correct_option;
        // Time is measured by the server, including time away from the session.
        const elapsed = Math.max(0, Date.now() - session.started_at.getTime());
        const time = Math.max(0, elapsed - (session.total_time_ms || 0));
        const [attempt] = await Attempt.create([{
            user_id: userId, session_id: id, question_id: questionId, selected_option: selected,
            is_correct: isCorrect, time_ms: time, subject: question.subject, pattern: question.pattern, difficulty: question.difficulty,
        }], { session: tx });
        session.attempt_ids.push(attempt._id as mongoose.Types.ObjectId);
        session.current_index = index + 1;
        session.total_time_ms = elapsed;
        session.correct_count = (session.correct_count || 0) + Number(isCorrect);
        const status = selected === 'SKIPPED' ? 'SKIPPED' : isCorrect ? 'CORRECT' : 'INCORRECT';
        const row = session.question_status.find(q => q.question_id.toString() === questionId);
        if (row) Object.assign(row, { status, attempt_id: attempt._id, time_ms: time });
        else session.question_status.push({ question_id: question._id as mongoose.Types.ObjectId, status, attempt_id: attempt._id as mongoose.Types.ObjectId, time_ms: time, order: index + 1 });
        await session.save({ session: tx }); // Serializes concurrent answers/finalization via document write conflicts.
        if (session.type === 'QUICK_PRACTICE' && selected !== 'SKIPPED') {
            const today = new Date().toISOString().slice(0, 10);
            const user = await User.findById(userId).session(tx);
            if (user) {
                const earlierCorrect = isCorrect && await Attempt.exists({ user_id: userId, question_id: questionId, is_correct: true, _id: { $ne: attempt._id } }).session(tx);
                if (isCorrect) { user.stats.total_correct += 1; if (!earlierCorrect) user.stats.total_solved += 1; }
                const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
                if (user.stats.last_active_date !== today || !user.stats.current_streak) user.stats.current_streak = user.stats.last_active_date === yesterday ? user.stats.current_streak + 1 : 1;
                user.stats.max_streak = Math.max(user.stats.max_streak, user.stats.current_streak);
                user.stats.last_active_date = today;
                await user.save({ session: tx });
            }
            await DailyActivity.updateOne({ user_id: userId, date: today }, { $inc: { time_spent_ms: time } }, { upsert: true, session: tx });
            await DailyActivity.updateOne({ user_id: userId, date: today, attempted_question_ids: { $ne: question._id } }, {
                $inc: { questions_solved: 1, [question.subject === 'QUANT' ? 'quant_solved' : 'reasoning_solved']: 1 },
                $addToSet: { attempted_question_ids: question._id },
            }, { session: tx });
            if (isCorrect) await DailyActivity.updateOne({ user_id: userId, date: today, correct_question_ids: { $ne: question._id } }, {
                $inc: { questions_correct: 1 }, $addToSet: { correct_question_ids: question._id },
            }, { session: tx });
        }
        return { success: true, is_correct: isCorrect, attempt_id: attempt._id, current_index: session.current_index };
    });
}

export async function finishSession(userId: string, id: string, action: 'complete' | 'timeout' | 'abandon') {
    validId(id);
    await dbConnect();
    return mongoose.connection.transaction(async tx => {
        const session = await Session.findOne({ _id: id, user_id: userId }).session(tx);
        if (!session) throw new ApiError(404, 'Session not found');
        if (session.status !== 'IN_PROGRESS') return { success: true, status: session.status, expired: session.expired };
        const now = Date.now();
        const expired = sessionExpired(session, now);
        if (action === 'timeout' && !expired) throw new ApiError(409, 'Session time has not expired');
        const attempts = await Attempt.find({ session_id: id, user_id: userId }).session(tx).lean();
        if (session.type === 'QUICK_PRACTICE' && action === 'complete' && !expired && session.current_index < session.question_ids.length) throw new ApiError(409, 'Answer or skip the remaining questions first');
        const end = expired ? session.started_at.getTime() + session.config.time_limit_ms : now;
        const abandoned = action === 'abandon' && !expired;
        const summary = session.type === 'SPRINT'
            ? await gradeSprint(session, attempts, userId, id, end, abandoned, tx)
            : summarizeAttempts(session.question_ids.length, attempts);
        Object.assign(session, summary, { status: abandoned ? 'ABANDONED' : 'COMPLETED', expired, completed_at: new Date(end) });
        await session.save({ session: tx });
        return { success: true, status: session.status, expired };
    });
}

async function gradeSprint(
    session: ISession,
    attempts: { _id: mongoose.Types.ObjectId; question_id: mongoose.Types.ObjectId; selected_option: string }[],
    userId: string,
    id: string,
    end: number,
    abandoned: boolean,
    tx: mongoose.ClientSession,
) {
    closeQuestionClock(session, end);
    const questions = await Question.find({ _id: { $in: session.question_ids } })
        .select('correct_option subject pattern difficulty').session(tx).lean();
    const questionsById = new Map(questions.map(question => [question._id.toString(), question]));
    const legacyAttempts = new Map(attempts.map(attempt => [attempt.question_id.toString(), attempt]));
    const results: SprintResultRow[] = [];
    const activity: { questionId: mongoose.Types.ObjectId; subject: 'QUANT' | 'REASONING'; timeMs: number; countsAsCorrect: boolean; firstCorrect: boolean }[] = [];

    for (const row of sprintRows(session)) {
        const questionId = row.question_id.toString();
        const legacy = legacyAttempts.get(questionId);
        const selected = row.selected_option ?? legacy?.selected_option;
        const question = questionsById.get(questionId);
        if (question && selected) {
            const isCorrect = selected !== 'SKIPPED' && selected === question.correct_option;
            row.status = selected === 'SKIPPED' ? 'SKIPPED' : isCorrect ? 'CORRECT' : 'INCORRECT';
            row.selected_option = selected;
            const answer = { selected_option: selected, is_correct: isCorrect, time_ms: row.time_ms };
            if (legacy) {
                await Attempt.updateOne({ _id: legacy._id }, { $set: answer }, { session: tx });
                row.attempt_id = legacy._id;
            } else if (!abandoned && selected !== 'SKIPPED') {
                const isRetry = Boolean(session.retry_of || await Attempt.exists({
                    user_id: userId, question_id: row.question_id, selected_option: { $ne: 'SKIPPED' },
                }).session(tx));
                const countsAsCorrect = isCorrect && !isRetry;
                const earlierCorrect = countsAsCorrect && await Attempt.exists({
                    user_id: userId, question_id: row.question_id, is_correct: true,
                    is_assisted: { $ne: true }, is_retry: { $ne: true },
                }).session(tx);
                const [attempt] = await Attempt.create([{
                    ...answer, user_id: userId, session_id: id, question_id: row.question_id, is_retry: isRetry,
                    subject: question.subject, pattern: question.pattern, difficulty: question.difficulty,
                }], { session: tx });
                row.attempt_id = attempt._id;
                session.attempt_ids.push(attempt._id);
                activity.push({ questionId: row.question_id, subject: question.subject, timeMs: row.time_ms, countsAsCorrect, firstCorrect: countsAsCorrect && !earlierCorrect });
            }
        } else {
            row.status = 'NOT_ATTEMPTED';
        }
        results.push({ status: row.status, time_ms: row.time_ms, pattern: question?.pattern ?? 'Unavailable' });
    }

    const elapsed = Math.max(0, end - session.started_at.getTime());
    if (activity.length) {
        const today = new Date(end).toISOString().slice(0, 10);
        const yesterday = new Date(end - 86_400_000).toISOString().slice(0, 10);
        const user = await User.findById(userId).session(tx);
        if (user) {
            user.stats.total_correct = (user.stats.total_correct || 0) + activity.filter(row => row.countsAsCorrect).length;
            user.stats.total_solved = (user.stats.total_solved || 0) + activity.filter(row => row.firstCorrect).length;
            const lastDate = user.stats.last_active_date;
            if (!lastDate || lastDate <= today) {
                if (lastDate !== today || !user.stats.current_streak) user.stats.current_streak = lastDate === yesterday ? user.stats.current_streak + 1 : 1;
                user.stats.max_streak = Math.max(user.stats.max_streak || 0, user.stats.current_streak);
                user.stats.last_active_date = today;
            }
            user.markModified('stats');
            await user.save({ session: tx });
        }
        await DailyActivity.updateOne({ user_id: userId, date: today }, {
            $inc: { sessions_completed: 1, time_spent_ms: activity.reduce((sum, row) => sum + row.timeMs, 0) },
        }, { upsert: true, session: tx });
        for (const row of activity) {
            await DailyActivity.updateOne({ user_id: userId, date: today, attempted_question_ids: { $ne: row.questionId } }, {
                $inc: { questions_solved: 1, [row.subject === 'QUANT' ? 'quant_solved' : 'reasoning_solved']: 1 },
                $addToSet: { attempted_question_ids: row.questionId },
            }, { session: tx });
            if (row.countsAsCorrect) await DailyActivity.updateOne({ user_id: userId, date: today, correct_question_ids: { $ne: row.questionId } }, {
                $inc: { questions_correct: 1 }, $addToSet: { correct_question_ids: row.questionId },
            }, { session: tx });
        }
    }
    const summary = summarizeSprint(results, elapsed);
    session.correct_count = summary.stats.correct;
    session.total_time_ms = elapsed;
    return summary;
}
