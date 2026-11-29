import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/core/db/connect";
import Attempt from "@/core/models/Attempt";
import Question from "@/core/models/Question";
import User from "@/core/models/User";
import DailyActivity from "@/core/models/DailyActivity";
import { recordSessionAttempt } from '@/lib/session-service';
import { apiError } from '@/lib/api-error';
import { getCurrentUser } from "@/lib/auth";

/**
 * POST /api/attempts - Record a new attempt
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

        const body = await req.json();
        const { questionId, optionSelected, timeMs, sessionId, isSprint } = body;
        if (sessionId) return NextResponse.json(await recordSessionAttempt(authUser.userId, sessionId, questionId, optionSelected));

        if (!questionId || !optionSelected) {
            return NextResponse.json(
                { error: "questionId and optionSelected are required" },
                { status: 400 }
            );
        }

        // Get question to check correct answer and get denormalized data
        const question = await Question.findById(questionId).lean();
        if (!question) {
            return NextResponse.json(
                { error: "Question not found" },
                { status: 404 }
            );
        }

        const is_correct = (question as any).correct_option === optionSelected;
        const userObjectId = new mongoose.Types.ObjectId(authUser.userId);
        const questionObjectId = new mongoose.Types.ObjectId(questionId);

        // Create the Attempt record
        const attempt = await Attempt.create({
            user_id: userObjectId,
            question_id: questionId,
            session_id: sessionId || null,
            selected_option: optionSelected,
            is_correct,
            time_ms: timeMs || 0,
            subject: (question as any).subject,
            pattern: (question as any).pattern,
            difficulty: (question as any).difficulty,
        });

        // Update DailyActivity
        // Use provided localDate if available, otherwise calculate from server time
        // This ensures the activity is recorded for the USER'S "today"
        const { localDate } = body;
        const now = new Date();

        const today = localDate || new Date(now.getTime() - (now.getTimezoneOffset() * 60000))
            .toISOString()
            .split('T')[0]; // YYYY-MM-DD

        // Ensure daily row exists and always accumulate time spent.
        await DailyActivity.updateOne(
            { user_id: userObjectId, date: today },
            {
                $inc: {
                    time_spent_ms: timeMs || 0,
                },
                $setOnInsert: {
                    questions_solved: 0,
                    questions_correct: 0,
                    quant_solved: 0,
                    reasoning_solved: 0,
                    games_played: 0,
                    sessions_completed: 0,
                    attempted_question_ids: [],
                    correct_question_ids: [],
                }
            },
            { upsert: true }
        );

        // Count only first attempt of a question per day toward daily solved.
        await DailyActivity.updateOne(
            {
                user_id: userObjectId,
                date: today,
                attempted_question_ids: { $ne: questionObjectId }
            },
            {
                $inc: {
                    questions_solved: 1,
                    quant_solved: (question as any).subject === 'QUANT' ? 1 : 0,
                    reasoning_solved: (question as any).subject === 'REASONING' ? 1 : 0,
                },
                $addToSet: { attempted_question_ids: questionObjectId }
            }
        );

        // Count only first correct attempt of a question per day toward daily correct/subject goals.
        if (is_correct) {
            await DailyActivity.updateOne(
                {
                    user_id: userObjectId,
                    date: today,
                    correct_question_ids: { $ne: questionObjectId }
                },
                {
                    $inc: {
                        questions_correct: 1,
                    },
                    $addToSet: { correct_question_ids: questionObjectId }
                }
            );
        }

        // Update User stats (User.stats)
        const alreadySolved = await Attempt.exists({
            user_id: userObjectId,
            question_id: questionId,
            is_correct: true,
            _id: { $ne: attempt._id } // exclude current
        });

        const userUpdate: any = {
            $set: { 'stats.last_active_date': today }
        };


        if (is_correct && !alreadySolved) {
            // Only update global stats if NOT a sprint (or if we want sprint to count, but user requested otherwise)
            if (!isSprint) {
                userUpdate.$inc = {
                    'stats.total_solved': 1,
                    'stats.total_correct': 1
                };
            }
        } else if (is_correct) {
            if (!isSprint) {
                userUpdate.$inc = {
                    'stats.total_correct': 1
                };
            }
        }

        // Streak logic
        const user = await User.findById(authUser.userId);
        if (user) {
            const lastDate = user.stats?.last_active_date;

            // If lastDate is today, we don't need to do anything with streak
            if (lastDate !== today) {
                // Calculate "yesterday" relative to the "today" we just determined
                // This correctly handles the timezone-adjusted date
                const todayDate = new Date(today);
                const yesterdayDate = new Date(todayDate);
                yesterdayDate.setDate(yesterdayDate.getDate() - 1);
                const yesterdayStr = yesterdayDate.toISOString().split('T')[0];

                if (lastDate === yesterdayStr) {
                    // Continue streak - last activity was yesterday
                    userUpdate.$inc = {
                        ...(userUpdate.$inc || {}),
                        'stats.current_streak': 1
                    };
                    // Update max streak if current becomes greater
                    const newStreak = (user.stats?.current_streak || 0) + 1;
                    if (newStreak > (user.stats?.max_streak || 0)) {
                        userUpdate.$set['stats.max_streak'] = newStreak;
                    }
                } else if (lastDate && lastDate > today) {
                    // If last active date is in future relative to "today" (weird edge case, maybe travel back in time?)
                    // Don't break streak, just keep it.
                } else {
                    // Streak broken - reset to 1 (since we just did an activity today)
                    userUpdate.$set['stats.current_streak'] = 1;
                }
            }
        }

        await User.findByIdAndUpdate(authUser.userId, userUpdate);

        return NextResponse.json({
            success: true,
            attempt: {
                id: attempt._id,
                is_correct,
                correct_option: (question as any).correct_option,
            },
        });

    } catch (error) { return apiError(error); }
}

/**
 * GET /api/attempts - Get previous attempts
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
        const questionId = searchParams.get('questionId');
        const limit = parseInt(searchParams.get('limit') || '10');

        const query: any = { user_id: authUser.userId };
        if (questionId) {
            query.question_id = questionId;
        }

        const attempts = await Attempt.find(query)
            .sort({ created_at: -1 })
            .limit(limit)
            .lean();

        return NextResponse.json({
            success: true,
            data: attempts.map((attempt: any) => ({
                id: attempt._id,
                question_id: attempt.question_id,
                option_selected: attempt.selected_option,
                is_correct: attempt.is_correct,
                created_at: attempt.created_at,
                time_ms: attempt.time_ms
            }))
        });

    } catch (error) { return apiError(error); }
}
