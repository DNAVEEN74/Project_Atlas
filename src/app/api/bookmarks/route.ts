import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import Bookmark from '@/core/models/Bookmark';
import Question from '@/core/models/Question';
import { getCurrentUser } from '@/lib/auth';
import { ApiError, apiError } from '@/lib/api-error';
import { isQuestionId, questionNumber } from '@/lib/practice';
import { practiceQuestions } from '@/lib/practice-catalog';

export async function GET(req: NextRequest) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Sign in to view your bookmarks');
        await dbConnect();
        const { searchParams } = req.nextUrl;
        const limit = Math.min(questionNumber(searchParams.get('limit')) || 20, 100);
        const page = Math.min(questionNumber(searchParams.get('page')) || 1, 100_000);
        const owner = { user_id: user.userId };
        const referencedIds = await Bookmark.find(owner).distinct('question_id');
        const visibleIds = await Question.find({ ...practiceQuestions, _id: { $in: referencedIds } }).distinct('_id');
        const filter = { ...owner, question_id: { $in: visibleIds } };
        const [bookmarks, total] = await Promise.all([
            Bookmark.find(filter).sort({ created_at: -1 }).skip((page - 1) * limit).limit(limit)
                .populate('question_id', 'text image pattern subject difficulty question_number source.exam source.year source.shift').lean(),
            Bookmark.countDocuments(filter),
        ]);
        return NextResponse.json({
            data: bookmarks.map(bookmark => ({ id: bookmark._id, question: bookmark.question_id, createdAt: bookmark.created_at })),
            pagination: { total, page, totalPages: Math.ceil(total / limit) },
        });
    } catch (error) { return apiError(error); }
}

export async function POST(req: NextRequest) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Sign in to save bookmarks');
        const { questionId, bookmarked } = (await req.json()) || {};
        if (!isQuestionId(questionId)) throw new ApiError(400, 'Invalid question ID');
        await dbConnect();
        if (!await Question.exists({ ...practiceQuestions, _id: questionId })) throw new ApiError(404, 'Question not found');
        const filter = { user_id: user.userId, question_id: questionId };
        const save = typeof bookmarked === 'boolean' ? bookmarked : !await Bookmark.exists(filter);
        if (save) await Bookmark.updateOne(filter, { $setOnInsert: filter }, { upsert: true });
        else await Bookmark.deleteOne(filter);
        return NextResponse.json({ bookmarked: save });
    } catch (error) { return apiError(error); }
}
