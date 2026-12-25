import { NextResponse } from "next/server";
import dbConnect from "@/core/db/connect";
import User from "@/core/models/User";
import Question from "@/core/models/Question";
import { getCurrentUser } from "@/lib/auth";
import { validateUserStreak } from "@/lib/streak";
import { practiceQuestions } from '@/lib/practice-catalog';

import DailyActivity from "@/core/models/DailyActivity";

export async function GET() {
    try {
        const authUser = await getCurrentUser();

        if (!authUser) {
            return NextResponse.json(
                { error: "Not authenticated" },
                { status: 401 }
            );
        }

        await dbConnect();

        const user = await User.findById(authUser.userId);

        // Fetch last 365 days of activity for heatmap
        const oneYearAgo = new Date();
        oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
        const dateString = oneYearAgo.toISOString().split('T')[0];

        const dailyActivities = await DailyActivity.find({
            user_id: authUser.userId,
            date: { $gte: dateString }
        }).sort({ date: 1 }).lean();


        if (user) {
            let userModified = false;

            // Validate streak on every profile fetch
            const streakUpdated = validateUserStreak(user);
            if (streakUpdated) userModified = true;

            // Backfill username if missing (Lazy Migration)
            if (!user.profile?.username) {
                const baseUsername = user.email.split('@')[0];
                const uniqueSuffix = Math.floor(Math.random() * 10000);
                if (!user.profile) user.profile = { name: 'User', username: '' };
                user.profile.username = `${baseUsername}${uniqueSuffix}`;
                userModified = true;
            }

            if (userModified) {
                await user.save();
            }
        }

        // Convert to plain object for response
        const userLean = user ? user.toObject() : null;

        if (!userLean) {
            return NextResponse.json(
                { error: "User not found" },
                { status: 404 }
            );
        }

        const totalQuestions = await Question.countDocuments(practiceQuestions);

        return NextResponse.json({
            user: {
                id: userLean._id,
                email: userLean.email,
                name: userLean.profile?.name,
                role: userLean.role ?? 'USER',
                username: userLean.profile?.username,
                avatar_url: userLean.profile?.avatar_url,

                // Computed Heatmap from DailyActivity
                heatmap: dailyActivities.map(activity => {
                    const count = activity.questions_solved;
                    let intensity = 0;
                    if (count > 0) intensity = 1;
                    if (count > 2) intensity = 2;
                    if (count > 4) intensity = 3;
                    if (count >= 10) intensity = 4;

                    return {
                        date: activity.date,
                        count: count,
                        intensity: intensity
                    };
                }),

                // Stats
                totalSolved: userLean.stats?.total_solved || 0,
                totalCorrect: userLean.stats?.total_correct || 0,
                streak: userLean.stats?.current_streak || 0,
                maxStreak: userLean.stats?.max_streak || 0,

                // Config/Prefs
                lastActive: userLean.stats?.last_active_date,
                dailyQuantGoal: userLean.preferences?.daily_quant_goal || 5,
                dailyReasoningGoal: userLean.preferences?.daily_reasoning_goal || 5,
                targetExam: userLean.target_exam,
                targetYear: userLean.target_year,
                totalQuestions
            },
        });
    } catch (error) {
        console.error("Get user error:", error);
        return NextResponse.json(
            { error: "Failed to get user" },
            { status: 500 }
        );
    }
}
