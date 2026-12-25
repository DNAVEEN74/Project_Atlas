import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/core/db/connect';
import { getCurrentUser } from '@/lib/auth';
import User from '@/core/models/User';
import DailyActivity from '@/core/models/DailyActivity';
import Attempt from '@/core/models/Attempt';
import Question from '@/core/models/Question';
import Session from '@/core/models/Session';
import { practiceQuestions } from '@/lib/practice-catalog';
import { apiError, ApiError } from '@/lib/api-error';
import { dashboardTopicName, normalizeSection, topicMetrics, utcDay, type CatalogTopic, type DashboardData, type Subject, type TopicMetricRow, type TrendDay } from '@/lib/dashboard-metrics';

const analyticsSums = {
    total: { $sum: 1 },
    correct: { $sum: { $cond: ['$is_correct', 1, 0] } },
    timed: { $sum: { $cond: [{ $gt: ['$time_ms', 0] }, 1, 0] } },
    time_ms: { $sum: { $max: ['$time_ms', 0] } },
};
const dayMs = 86_400_000;

async function dailyProblem(today: string): Promise<DashboardData['problem']> {
    const size = await Question.countDocuments(practiceQuestions);
    if (!size) return null;
    const day = Math.floor(Date.parse(today) / dayMs);
    const row = await Question.findOne(practiceQuestions).sort({ _id: 1 }).skip(day % size)
        .select('subject pattern topic difficulty').lean();
    return row ? { id: row._id.toString(), subject: row.subject, topic: dashboardTopicName(row.pattern, row.topic), difficulty: row.difficulty } : null;
}

export async function GET(req: Request) {
    try {
        const auth = await getCurrentUser();
        if (!auth) throw new ApiError(401, 'Authentication required');
        await dbConnect();
        const userId = new mongoose.Types.ObjectId(auth.userId);
        const now = Date.now();
        const today = utcDay(now);
        const section = normalizeSection(new URL(req.url).searchParams.get('section'));
        const subjectFilter = section === 'ALL' ? {} : { subject: section };
        const excludedSprints = await Session.distinct('_id', { user_id: userId, type: 'SPRINT', status: { $ne: 'COMPLETED' } });
        const match = { user_id: userId, selected_option: { $ne: 'SKIPPED' }, session_id: { $nin: excludedSprints }, ...subjectFilter };
        const [user, daily, [analytics], bank, recent, problem, completedSprints] = await Promise.all([
            User.findById(userId).select('profile.name preferences stats.max_streak').lean(),
            DailyActivity.find({ user_id: userId, date: { $gte: utcDay(now - 365 * dayMs), $lte: today } })
                .select('date questions_solved quant_solved reasoning_solved -_id').sort({ date: 1 }).lean(),
            Attempt.aggregate<{ topics: TopicMetricRow[]; trend: TrendDay[] }>([
                { $match: match },
                { $set: { kind: { $cond: [{ $eq: ['$is_assisted', true] }, 'assisted', { $cond: [{ $eq: ['$is_retry', true] }, 'retry', 'first'] }] } } },
                { $facet: {
                    topics: [{ $group: { _id: { pattern: '$pattern', subject: '$subject', kind: '$kind' }, ...analyticsSums } }],
                    trend: [
                        { $match: { kind: 'first', created_at: { $gte: new Date(utcDay(now - 27 * dayMs)) } } },
                        { $group: { _id: { day: { $dateToString: { format: '%Y-%m-%d', date: '$created_at' } }, subject: '$subject' }, ...analyticsSums } },
                    ],
                } },
            ]),
            Question.aggregate<CatalogTopic>([
                { $match: { ...practiceQuestions, ...subjectFilter } },
                { $group: { _id: { pattern: '$pattern', subject: '$subject' }, count: { $sum: 1 } } },
            ]),
            Attempt.find(match).select('question_id subject pattern time_ms is_correct is_assisted is_retry created_at')
                .sort({ created_at: -1 }).limit(15).lean(),
            dailyProblem(today),
            Session.countDocuments({ user_id: userId, type: 'SPRINT', status: 'COMPLETED' }),
        ]);
        if (!user) throw new ApiError(404, 'User not found');

        const recentQuestionIds = recent.flatMap(row => row.question_id ? [row.question_id] : []);
        const recentQuestions = recentQuestionIds.length > 0
            ? await Question.find({ ...practiceQuestions, _id: { $in: recentQuestionIds } }).select('text').lean()
            : [];
        const questionText = new Map(recentQuestions.map(question => [question._id.toString(), question.text]));
        const sprintCount = completedSprints + excludedSprints.length;

        const todayActivity = daily.find(day => day.date === today);
        if (todayActivity && (todayActivity.quant_solved || 0) + (todayActivity.reasoning_solved || 0) < todayActivity.questions_solved) {
            const todayCounts = await Attempt.aggregate<{ _id: Subject; unique: number }>([
                { $match: { ...match, created_at: { $gte: new Date(today) }, subject: { $in: ['QUANT', 'REASONING'] } } },
                { $group: { _id: { subject: '$subject', question: '$question_id' } } },
                { $group: { _id: '$_id.subject', unique: { $sum: 1 } } },
            ]);
            todayActivity.quant_solved = Math.max(todayActivity.quant_solved || 0, todayCounts.find(row => row._id === 'QUANT')?.unique ?? 0);
            todayActivity.reasoning_solved = Math.max(todayActivity.reasoning_solved || 0, todayCounts.find(row => row._id === 'REASONING')?.unique ?? 0);
        }
        const dashboard: DashboardData = {
            user: { name: user.profile.name, maxStreak: user.stats.max_streak || 0 },
            goals: { QUANT: user.preferences?.daily_quant_goal ?? 5, REASONING: user.preferences?.daily_reasoning_goal ?? 5 },
            today,
            heatmap: daily.map(day => ({
                date: day.date, questions_solved: day.questions_solved || 0, quant_solved: day.quant_solved || 0, reasoning_solved: day.reasoning_solved || 0,
            })),
            topics: topicMetrics(bank, analytics?.topics ?? []),
            trend: analytics?.trend ?? [],
            sprintDiscipline: sprintCount > 0 ? completedSprints / sprintCount : 0,
            problem,
            recent: recent.map(row => {
                const questionId = row.question_id?.toString();
                return {
                    id: row._id.toString(), questionId: questionId && questionText.has(questionId) ? questionId : undefined,
                    questionText: questionId ? questionText.get(questionId) : undefined,
                    subject: row.subject, topic: dashboardTopicName(row.pattern),
                    correct: row.is_correct, kind: row.is_assisted ? 'assisted' : row.is_retry ? 'retry' : 'first',
                    timeMs: row.time_ms, date: row.created_at.toISOString(),
                };
            }),
        };
        return NextResponse.json({ success: true, dashboard });
    } catch (error) {
        return apiError(error);
    }
}
