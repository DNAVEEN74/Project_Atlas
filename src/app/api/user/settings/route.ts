import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import User from '@/core/models/User';
import dbConnect from '@/core/db/connect';
import { apiError, ApiError } from '@/lib/api-error';
export async function PUT(req: Request) {
    try {
        const auth = await getCurrentUser();
        if (!auth) throw new ApiError(401, 'Authentication required');
        const { dailyQuantGoal, dailyReasoningGoal, targetYear } = await req.json();
        if (![dailyQuantGoal, dailyReasoningGoal].every(v => Number.isInteger(v) && v >= 5 && v <= 100) || !Number.isInteger(targetYear) || targetYear < new Date().getFullYear() || targetYear > new Date().getFullYear() + 5) throw new ApiError(400, 'Choose daily goals from 5–100 and a target year within the next five years');
        await dbConnect();
        const user = await User.findByIdAndUpdate(auth.userId, { $set: {
            'preferences.daily_quant_goal': dailyQuantGoal, 'preferences.daily_reasoning_goal': dailyReasoningGoal, target_year: targetYear,
        } }, { new: true, runValidators: true });
        if (!user) throw new ApiError(404, 'User not found');
        return NextResponse.json({ success: true });
    } catch (error) { return apiError(error); }
}
