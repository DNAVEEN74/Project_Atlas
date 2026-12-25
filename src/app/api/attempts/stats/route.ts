import { NextResponse } from 'next/server';
import { Types } from 'mongoose';
import dbConnect from '@/core/db/connect';
import Attempt from '@/core/models/Attempt';
import Question from '@/core/models/Question';
import { getCurrentUser } from '@/lib/auth';
import { ApiError, apiError } from '@/lib/api-error';
import { practiceQuestions } from '@/lib/practice-catalog';

type Topic = { _id: string; total: number; correct: number; subject: string };
type Overall = { total: number; correct: number; totalTime: number; timed: number };
const percent = (correct: number, total: number) => total ? Math.round(correct / total * 100) : 0;

export async function GET() {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Sign in to see your practice statistics');
        await dbConnect();
        const [stats, patterns] = await Promise.all([
            Attempt.aggregate<{ overall: Overall[]; byTopic: Topic[] }>([
                { $match: {
                    user_id: new Types.ObjectId(user.userId), selected_option: { $ne: 'SKIPPED' },
                    is_assisted: { $ne: true }, is_retry: { $ne: true },
                } },
                { $facet: {
                    overall: [{ $group: {
                        _id: null, total: { $sum: 1 }, correct: { $sum: { $cond: ['$is_correct', 1, 0] } },
                        totalTime: { $sum: '$time_ms' }, timed: { $sum: { $cond: [{ $gt: ['$time_ms', 0] }, 1, 0] } },
                    } }],
                    byTopic: [{ $group: {
                        _id: '$pattern', total: { $sum: 1 }, correct: { $sum: { $cond: ['$is_correct', 1, 0] } },
                        subject: { $first: '$subject' },
                    } }],
                } },
            ]),
            Question.aggregate<{ _id: string; subject: string }>([
                { $match: practiceQuestions },
                { $group: { _id: '$pattern', subject: { $first: '$subject' } } },
            ]),
        ]);
        const overall = stats[0]?.overall[0] || { total: 0, correct: 0, totalTime: 0, timed: 0 };
        const topics = (stats[0]?.byTopic || []).map(topic => ({
            name: topic._id, total: topic.total, correct: topic.correct, subject: topic.subject,
            accuracy: percent(topic.correct, topic.total),
        }));
        const topicMap = new Map(topics.map(topic => [topic.name, topic]));
        const allTopics = patterns.map(pattern => topicMap.get(pattern._id) || {
            name: pattern._id, total: 0, correct: 0, accuracy: 0, subject: pattern.subject,
        });
        const byAccuracy = [...topics].sort((a, b) => b.accuracy - a.accuracy || b.total - a.total);
        const byWeakness = [...topics].sort((a, b) => a.accuracy - b.accuracy || b.total - a.total);
        const wrong = overall.total - overall.correct;
        return NextResponse.json({
            data: {
                total: overall.total, correct: overall.correct, correctPct: percent(overall.correct, overall.total),
                wrong, wrongPct: percent(wrong, overall.total),
                avgTimeSec: overall.timed ? Math.round(overall.totalTime / overall.timed / 1000) : 0,
                bestTopic: byAccuracy[0] || null, worstTopic: byWeakness[0] || null, allTopics,
            },
        });
    } catch (error) { return apiError(error); }
}
