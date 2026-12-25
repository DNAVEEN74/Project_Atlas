import { finishSession } from '@/lib/session-service';
import { sessionExpired } from '@/lib/session-rules';
import { rateLimit } from '@/lib/rate-limit';
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/core/db/connect";
import Session from "@/core/models/Session";
import Question from "@/core/models/Question";
import Attempt from "@/core/models/Attempt";
import Pattern from "@/core/models/Pattern";
import { getCurrentUser } from "@/lib/auth";
import { practiceQuestions } from '@/lib/practice-catalog';

/**
 * POST /api/sessions - Create a new sprint/practice session
 */
export async function POST(req: NextRequest) {
    try {
        const authUser = await getCurrentUser();
        if (!authUser) {
            return NextResponse.json(
                { error: "Authentication required" },
                { status: 401 }
            );
        }

        await dbConnect();
        const userId = authUser.userId;

        const body = await req.json();
        const {
            type = 'SPRINT',
            config
        } = body;

        const blocked = await rateLimit(`session-create:${userId}`, 20, 60_000);
        if (blocked) return blocked;
        if (type !== 'QUICK_PRACTICE') return NextResponse.json({ error: 'Use /api/sprint to start a timed sprint' }, { status: 400 });
        if (!config || !['QUANT','REASONING'].includes(config.subject) || !Number.isInteger(config.question_count) || config.question_count < 1 || config.question_count > 20) return NextResponse.json({ error: 'Choose a subject and 1–20 questions' }, { status: 400 });
        const { subject, question_count: countNeeded } = config;
        const questionFilter = { ...practiceQuestions, subject };
        const objectUserId = new mongoose.Types.ObjectId(userId);
        const excludedSprints = await Session.distinct('_id', { user_id: objectUserId, type: 'SPRINT', status: { $ne: 'COMPLETED' } });
        const practiceHistory = { user_id: objectUserId, subject, selected_option: { $ne: 'SKIPPED' }, session_id: { $nin: excludedSprints } };

        const topicStats = await Attempt.aggregate<{ pattern: string }>([
            { $match: { ...practiceHistory, is_retry: { $ne: true }, is_assisted: { $ne: true } } },
            {
                $group: {
                    _id: '$pattern',
                    total: { $sum: 1 },
                    correct: { $sum: { $cond: ['$is_correct', 1, 0] } }
                }
            },
            {
                $project: {
                    pattern: '$_id',
                    accuracy: { $divide: ['$correct', '$total'] },
                    total: 1
                }
            },
            { $match: { accuracy: { $lt: 0.6 }, total: { $gte: 3 } } }
        ]);
        const weakPatterns = topicStats.map(row => row.pattern);

        // 3. Find Stale Topics (Not practiced in 7 days)
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

        const recentPatterns = await Attempt.distinct('pattern', {
            ...practiceHistory,
            created_at: { $gte: sevenDaysAgo }
        });
        const allPatterns = await Pattern.find({ subject }).distinct('code');
        const stalePatterns = allPatterns.filter(pattern => !recentPatterns.includes(pattern));

        // 4. Select Questions
        const weakCount = Math.floor(countNeeded * 0.5);
        const staleCount = Math.floor(countNeeded * 0.3);
        const randomCount = countNeeded - weakCount - staleCount;

        const [weakQs, staleQs, randomQs] = await Promise.all([
            // Weak
            weakPatterns.length > 0 && weakCount > 0 ? Question.aggregate<{ _id: mongoose.Types.ObjectId }>([
                { $match: { ...questionFilter, pattern: { $in: weakPatterns } } },
                { $sample: { size: weakCount } },
                { $project: { _id: 1 } }
            ]) : [],
            // Stale
            stalePatterns.length > 0 && staleCount > 0 ? Question.aggregate<{ _id: mongoose.Types.ObjectId }>([
                { $match: { ...questionFilter, pattern: { $in: stalePatterns } } },
                { $sample: { size: staleCount } },
                { $project: { _id: 1 } }
            ]) : [],
            // Random
            Question.aggregate<{ _id: mongoose.Types.ObjectId }>([
                { $match: questionFilter },
                { $sample: { size: randomCount + (weakPatterns.length === 0 ? weakCount : 0) + (stalePatterns.length === 0 ? staleCount : 0) } }, // Fallback if others empty
                { $project: { _id: 1 } }
            ])
        ]);

        // Deduplicate IDs just in case
        const allIds = [...weakQs, ...staleQs, ...randomQs].map(q => q._id.toString());
        const questionIds = Array.from(new Set(allIds)).map(id => new mongoose.Types.ObjectId(id));

        // If we still don't have enough (e.g. no weak patterns), fill with random
        if (questionIds.length < countNeeded) {
            const remainder = countNeeded - questionIds.length;
            const extraQs = await Question.aggregate<{ _id: mongoose.Types.ObjectId }>([
                { $match: { ...questionFilter, _id: { $nin: questionIds } } },
                { $sample: { size: remainder } },
                { $project: { _id: 1 } }
            ]);
            questionIds.push(...extraQs.map(question => question._id));
        }

        if (questionIds.length === 0) {
            return NextResponse.json(
                { error: "No questions found matching criteria" },
                { status: 404 }
            );
        }

        // Create Session
        const session = await Session.create({
            user_id: new mongoose.Types.ObjectId(userId),
            type,
            config: {
                subject,
                patterns: [...new Set([...weakPatterns, ...stalePatterns])],
                difficulty: 'MIXED',
                question_count: questionIds.length,
                time_limit_ms: 0
            },
            question_ids: questionIds,
            question_status: questionIds.map((id, index) => ({ question_id: id, status: 'NOT_ATTEMPTED', time_ms: 0, order: index + 1 })),
            started_at: new Date(),
            status: 'IN_PROGRESS',
            current_index: 0
        });

        return NextResponse.json({ success: true, session });

    } catch (error) {
        console.error("Create session error:", error);
        return NextResponse.json(
            { error: "Failed to create session" },
            { status: 500 }
        );
    }
}

/**
 * GET /api/sessions/history - Get past sessions
 */
export async function GET(req: NextRequest) {
    try {
        const authUser = await getCurrentUser();
        if (!authUser) {
            return NextResponse.json(
                { error: "Authentication required" },
                { status: 401 }
            );
        }

        await dbConnect();

        const { searchParams } = new URL(req.url);
        const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit')) || 20));
        const offset = Math.max(0, Number(searchParams.get('offset')) || 0);
        const status = searchParams.get('status');

        const query = { user_id: authUser.userId, ...(status ? { status } : {}) };

        const sessions = await Session.find(query)
            .sort({ created_at: -1 })
            .skip(offset)
            .limit(limit)
            .lean();

        const result = [];
        for (const session of sessions) {
            if (session.status === 'IN_PROGRESS' && sessionExpired(session)) {
                const ended = await finishSession(authUser.userId, session._id.toString(), 'timeout');
                if (status !== 'IN_PROGRESS') result.push({ ...session, ...ended });
            } else if (session.type === 'SPRINT' && session.status === 'IN_PROGRESS') {
                result.push({
                    _id: session._id, type: session.type, status: session.status, config: session.config,
                    current_index: session.current_index, started_at: session.started_at,
                    answered_count: session.question_status.filter(row => row.status === 'ANSWERED' || row.status === 'CORRECT' || row.status === 'INCORRECT').length,
                });
            } else result.push(session);
        }

        return NextResponse.json({
            data: result
        });
    } catch (error) {
        console.error("Get sessions error:", error);
        return NextResponse.json(
            { error: "Failed to get sessions" },
            { status: 500 }
        );
    }
}
