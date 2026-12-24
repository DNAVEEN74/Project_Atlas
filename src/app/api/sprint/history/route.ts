import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/core/db/connect';
import Session from '@/core/models/Session';
import { getCurrentUser } from '@/lib/auth';
import { apiError, ApiError } from '@/lib/api-error';
import { sprintScore } from '@/lib/session-rules';

export async function GET(req: Request) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Authentication required');
        await dbConnect();
        const params = new URL(req.url).searchParams;
        const page = Math.max(1, Number.parseInt(params.get('page') ?? '1') || 1);
        const limit = Math.min(50, Math.max(1, Number.parseInt(params.get('limit') ?? '10') || 10));
        const subject = params.get('filter');
        const query = {
            user_id: new mongoose.Types.ObjectId(user.userId), type: 'SPRINT',
            status: { $in: ['COMPLETED', 'ABANDONED'] },
            ...(subject === 'QUANT' || subject === 'REASONING' ? { 'config.subject': subject } : {}),
        };
        const [sessions, [stats]] = await Promise.all([
            Session.find(query).sort({ created_at: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            Session.aggregate([
                { $match: query },
                { $group: {
                    _id: null, totalSprints: { $sum: 1 },
                    completedCount: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
                    avgAccuracy: { $avg: '$stats.accuracy' }, avgTimePerQuestion: { $avg: '$stats.avg_time_ms' },
                } },
            ]),
        ]);
        const formatted = sessions.map(session => {
            const totalQuestions = session.stats?.total_questions || session.config.question_count;
            const correct = session.stats?.correct ?? session.correct_count ?? 0;
            const incorrect = session.stats?.incorrect ?? 0;
            return {
                id: session._id.toString(), createdAt: session.created_at ?? session.started_at,
                subject: session.config.subject, topics: session.config.patterns,
                difficulty: session.config.difficulty, difficulties: session.config.difficulties, years: session.config.years,
                score: correct, marks: sprintScore(correct, incorrect, totalQuestions, session.config.penalty),
                incorrectCount: incorrect, skippedCount: session.stats?.skipped ?? 0, totalQuestions,
                attempted: session.stats?.attempted ?? 0, accuracy: session.stats?.accuracy ?? 0,
                timeTaken: session.stats?.total_time_ms ?? session.total_time_ms ?? 0,
                completed: session.status === 'COMPLETED', expired: Boolean(session.expired),
                topicPerformance: session.topic_performance ?? [],
            };
        });
        const total = stats?.totalSprints ?? 0;
        return NextResponse.json({
            stats: {
                totalSprints: total, completedCount: stats?.completedCount ?? 0,
                avgAccuracy: Math.round(stats?.avgAccuracy ?? 0),
                avgTimePerQuestion: Math.round((stats?.avgTimePerQuestion ?? 0) / 1000),
            },
            sessions: formatted, pagination: { current: page, total, pages: Math.ceil(total / limit), limit },
        });
    } catch (error) {
        return apiError(error);
    }
}
