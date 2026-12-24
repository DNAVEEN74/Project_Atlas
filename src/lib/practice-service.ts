import mongoose from 'mongoose';
import Attempt, { type IAttempt } from '@/core/models/Attempt';
import DailyActivity from '@/core/models/DailyActivity';
import User from '@/core/models/User';
import Question from '@/core/models/Question';
import { ApiError } from './api-error';
import { practiceQuestions } from './practice-catalog';
import { isQuestionId, practiceDate, practiceTime, type PracticeAttempt } from './practice';
import { issuePracticeToken, verifyPracticeToken } from './practice-token';

export function practiceAttempt(row: Pick<IAttempt, 'selected_option' | 'is_correct' | 'is_assisted' | 'is_retry' | 'time_ms'> & { _id?: unknown }): PracticeAttempt {
    return {
        id: row._id == null ? undefined : String(row._id),
        option_selected: row.selected_option,
        is_correct: row.is_correct,
        is_assisted: Boolean(row.is_assisted),
        is_retry: Boolean(row.is_retry),
        time_ms: row.time_ms,
    };
}

export async function savePracticeAnswer(body: Record<string, unknown>, userId?: string) {
    const { questionId, optionSelected, requestId, hintToken, solutionToken } = body;
    if (!isQuestionId(questionId) || typeof optionSelected !== 'string' || optionSelected.length > 8) throw new ApiError(400, 'Choose a valid answer option');
    const question = await Question.findOne({ ...practiceQuestions, _id: questionId }).lean();
    if (!question) throw new ApiError(404, 'Question not found');
    if (!question.options.some(option => option.id === optionSelected)) throw new ApiError(400, 'Choose a valid answer option');

    const qId = String(question._id);
    const isAssisted = verifyPracticeToken(hintToken, 'hint', qId, userId) || verifyPracticeToken(solutionToken, 'solution', qId, userId);
    const base = {
        selected_option: optionSelected,
        is_correct: question.correct_option === optionSelected,
        is_assisted: isAssisted,
        is_retry: false,
        time_ms: practiceTime(body.timeMs),
    };
    const answerToken = issuePracticeToken('answer', qId, userId);
    if (!userId) return { ...practiceAttempt({ ...base, is_retry: body.retry === true }), answerToken };
    if (typeof requestId !== 'string' || !/^[a-z\d-]{16,64}$/i.test(requestId)) throw new ApiError(400, 'Missing attempt reference');

    const today = practiceDate();
    const yesterday = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10);
    const reference = { user_id: userId, practice_request_id: requestId };
    function replay(existing: IAttempt) {
        if (String(existing.question_id) !== qId || existing.selected_option !== optionSelected) throw new ApiError(409, 'This attempt reference is already in use');
        return practiceAttempt(existing);
    }

    const result = await mongoose.connection.transaction(async session => {
        const existing = await Attempt.findOne(reference).session(session);
        if (existing) return replay(existing);
        const user = await User.findById(userId).session(session);
        if (!user) throw new ApiError(401, 'Sign in again to save your progress');
        const isRetry = Boolean(await Attempt.exists({
            user_id: userId, question_id: question._id, session_id: null,
            selected_option: { $ne: 'SKIPPED' },
        }).session(session));
        const countsAsCorrect = base.is_correct && !isRetry && !base.is_assisted;
        const earlierCorrect = countsAsCorrect && await Attempt.exists({
            user_id: userId, question_id: question._id, is_correct: true,
            is_assisted: { $ne: true }, is_retry: { $ne: true },
        }).session(session);
        const [attempt] = await Attempt.create([{
            ...base,
            is_retry: isRetry,
            user_id: userId,
            question_id: question._id,
            practice_request_id: requestId,
            subject: question.subject,
            pattern: question.pattern,
            difficulty: question.difficulty,
        }], { session });

        await DailyActivity.updateOne({ user_id: userId, date: today }, {
            $inc: { time_spent_ms: base.time_ms },
        }, { upsert: true, session });
        await DailyActivity.updateOne({
            user_id: userId, date: today, attempted_question_ids: { $ne: question._id },
        }, {
            $inc: { questions_solved: 1, [question.subject === 'QUANT' ? 'quant_solved' : 'reasoning_solved']: 1 },
            $addToSet: { attempted_question_ids: question._id },
        }, { session });
        if (countsAsCorrect) {
            await DailyActivity.updateOne({
                user_id: userId, date: today, correct_question_ids: { $ne: question._id },
            }, {
                $inc: { questions_correct: 1 },
                $addToSet: { correct_question_ids: question._id },
            }, { session });
            user.stats.total_correct = (user.stats.total_correct || 0) + 1;
            if (!earlierCorrect) user.stats.total_solved = (user.stats.total_solved || 0) + 1;
        }
        const lastDate = user.stats.last_active_date;
        if (!lastDate || lastDate <= today) {
            if (lastDate !== today || !user.stats.current_streak) {
                user.stats.current_streak = lastDate === yesterday ? (user.stats.current_streak || 0) + 1 : 1;
            }
            user.stats.max_streak = Math.max(user.stats.max_streak || 0, user.stats.current_streak);
            user.stats.last_active_date = today;
        }
        // Force a per-user write even on subsequent untimed attempts on the same day.
        user.markModified('stats');
        await user.save({ session });
        return practiceAttempt(attempt);
    }).catch(async (error: unknown) => {
        if ((error as { code?: number }).code !== 11000) throw error;
        const existing = await Attempt.findOne(reference);
        if (!existing) throw error;
        return replay(existing);
    });
    return { ...result, answerToken };
}
