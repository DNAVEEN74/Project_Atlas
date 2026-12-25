import { NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import User from '@/core/models/User';
import { getCurrentUser, hashPassword, verifyPassword } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { ApiError, apiError } from '@/lib/api-error';

export async function POST(req: Request) {
    try {
        const auth = await getCurrentUser();
        if (!auth) throw new ApiError(401, 'Sign in to change your password');
        const { currentPassword, newPassword } = (await req.json()) || {};
        if (typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 1024 || typeof newPassword !== 'string') {
            throw new ApiError(400, 'Current and new passwords are required');
        }
        if (newPassword.length < 6 || Buffer.byteLength(newPassword, 'utf8') > 72) {
            throw new ApiError(400, 'Use at least 6 characters and up to 72 UTF-8 bytes for your new password');
        }
        const blocked = await rateLimit('change-password:' + auth.userId, 5, 900_000);
        if (blocked) return blocked;
        await dbConnect();
        const user = await User.findById(auth.userId).select('password_hash').lean();
        if (!user || !await verifyPassword(currentPassword, user.password_hash)) throw new ApiError(403, 'Incorrect current password');
        const result = await User.updateOne({ _id: auth.userId, password_hash: user.password_hash }, {
            $set: { password_hash: await hashPassword(newPassword) },
            $unset: { password_reset_token: '', password_reset_expires: '' },
        });
        if (!result.matchedCount) throw new ApiError(409, 'Your password changed. Verify your current password and try again.');
        return NextResponse.json({ success: true });
    } catch (error) { return apiError(error); }
}
