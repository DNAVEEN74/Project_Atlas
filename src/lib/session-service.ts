import mongoose from 'mongoose';
import dbConnect from '@/core/db/connect';
import Session from '@/core/models/Session';
import Attempt from '@/core/models/Attempt';
import Question from '@/core/models/Question';
import User from '@/core/models/User';
import DailyActivity from '@/core/models/DailyActivity';
import { ApiError } from './api-error';
import { sessionExpired, summarizeAttempts } from './session-rules';

function validId(id: string) {
    if (typeof id !== 'string' || !/^[a-f\d]{24}$/i.test(id)) throw new ApiError(400, 'Invalid session or question ID');
}

export async function recordSessionAttempt(userId: string, id: string, questionId: string, selected: string) {
    validId(id); validId(questionId);
    await dbConnect();
    return mongoose.connection.transaction(async tx => {
        const session = await Session.findOne({ _id: id, user_id: userId }).session(tx);
        if (!session) throw new ApiError(404, 'Session not found');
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
        const expired = sessionExpired(session);
        if (action === 'timeout' && !expired) throw new ApiError(409, 'Session time has not expired');
        const attempts = await Attempt.find({ session_id: id, user_id: userId }).session(tx).lean();
        if (action === 'complete' && !expired && session.current_index < session.question_ids.length) throw new ApiError(409, 'Answer or skip the remaining questions first');
        const summary = summarizeAttempts(session.question_ids.length, attempts);
        Object.assign(session, summary, { status: action === 'abandon' && !expired ? 'ABANDONED' : 'COMPLETED', expired, completed_at: new Date() });
        await session.save({ session: tx });
        return { success: true, status: session.status, expired };
    });
}
