import { NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import User from '@/core/models/User';
import { getCurrentUser } from '@/lib/auth';
import { ApiError, apiError } from '@/lib/api-error';

export async function PUT(req: Request) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Sign in to edit your profile');
        const { name } = (await req.json()) || {};
        if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) throw new ApiError(400, 'Enter a name of up to 100 characters');
        await dbConnect();
        const updated = await User.findByIdAndUpdate(user.userId, { $set: { 'profile.name': name.trim() } }, {
            new: true, runValidators: true,
        }).select('profile').lean();
        if (!updated) throw new ApiError(404, 'Account not found');
        return NextResponse.json({ success: true, user: { name: updated.profile.name, avatar_url: updated.profile.avatar_url } });
    } catch (error) { return apiError(error); }
}
