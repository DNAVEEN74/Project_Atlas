import mongoose from 'mongoose';
import dbConnect from '@/core/db/connect';
import Attempt from '@/core/models/Attempt';
import Bookmark from '@/core/models/Bookmark';
import DailyActivity from '@/core/models/DailyActivity';
import GameScore from '@/core/models/GameScore';
import OtpStore from '@/core/models/OtpStore';
import Report from '@/core/models/Report';
import Session from '@/core/models/Session';
import StudyCollection from '@/core/models/StudyCollection';
import StudyQuestion from '@/core/models/StudyQuestion';
import User from '@/core/models/User';
import { ApiError } from './api-error';
import { getCurrentUser, verifyPassword } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { deleteUserAvatars } from '@/lib/r2';

export async function authorizeDataRequest(req: Request) {
    const auth = await getCurrentUser();
    if (!auth) throw new ApiError(401, 'Sign in to manage your account data');
    const { currentPassword, confirm } = (await req.json()) || {};
    if (typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 1024) {
        throw new ApiError(400, 'Enter your current password');
    }
    const limited = await rateLimit('account-data:' + auth.userId, 5, 900_000);
    if (limited) return { account: null, response: limited, confirm: undefined };
    await dbConnect();
    const account = await User.findById(auth.userId).select('email password_hash profile.avatar_url').lean();
    if (!account || !await verifyPassword(currentPassword, account.password_hash)) throw new ApiError(403, 'Incorrect current password');
    return { account, response: null, confirm };
}

export async function accountExport(userId: string) {
    const owner = { user_id: userId };
    const [profile, attempts, bookmarks, dailyActivity, gameScores, reports, sessions, collections, study] = await Promise.all([
        User.findById(userId).select('email profile target_exam target_year preferences stats sprint_configs role created_at updated_at is_email_verified').lean(),
        Attempt.find(owner).select('-practice_request_id -__v').lean(),
        Bookmark.find(owner).select('-__v').lean(),
        DailyActivity.find(owner).select('-__v').lean(),
        GameScore.find(owner).select('-__v').lean(),
        Report.find(owner).select('question_id reason description status created_at').lean(),
        Session.find(owner).select('-__v').lean(),
        StudyCollection.find(owner).select('name question_ids').lean(),
        StudyQuestion.find(owner).select('question_id note review_due_at review_interval_days updated_at').lean(),
    ]);
    if (!profile) throw new ApiError(404, 'Account not found');
    return {
        formatVersion: 1,
        exportedAt: new Date().toISOString(),
        profile, attempts, bookmarks, dailyActivity, gameScores, reports, sessions, collections, study,
    };
}

export async function deleteAccount(account: { _id: mongoose.Types.ObjectId; email: string; password_hash: string; profile?: { avatar_url?: string } }) {
    try {
        await deleteUserAvatars(String(account._id), account.profile?.avatar_url);
    } catch (error) {
        console.error('Account avatar cleanup failed:', error);
        throw new ApiError(503, 'Avatar storage is temporarily unavailable. Try again shortly.');
    }
    const owner = { user_id: account._id };
    await mongoose.connection.transaction(async session => {
        const result = await User.deleteOne({ _id: account._id, password_hash: account.password_hash }, { session });
        if (!result.deletedCount) throw new ApiError(409, 'Your account changed. Verify your current password and try again.');
        await Attempt.deleteMany(owner, { session });
        await Bookmark.deleteMany(owner, { session });
        await DailyActivity.deleteMany(owner, { session });
        await GameScore.deleteMany(owner, { session });
        await Report.deleteMany(owner, { session });
        await Session.deleteMany(owner, { session });
        await StudyCollection.deleteMany(owner, { session });
        await StudyQuestion.deleteMany(owner, { session });
        await OtpStore.deleteMany({ email: account.email }, { session });
    });
}
