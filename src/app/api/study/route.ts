import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import dbConnect from '@/core/db/connect';
import Attempt from '@/core/models/Attempt';
import Bookmark from '@/core/models/Bookmark';
import Question from '@/core/models/Question';
import StudyCollection from '@/core/models/StudyCollection';
import StudyQuestion from '@/core/models/StudyQuestion';
import { ApiError, apiError } from '@/lib/api-error';
import { getCurrentUser } from '@/lib/auth';
import { isQuestionId, parsePracticeFilters, questionNumber } from '@/lib/practice';
import { duplicateQuestionNumbers, practiceQuestions, questionSlug } from '@/lib/practice-catalog';
import { nextReviewInterval, type StudyListItem, type StudyQuestionData } from '@/lib/study';

async function collectionsFor(userId: string, questionId?: string) {
    const collections = await StudyCollection.find({ user_id: userId }).sort({ name_key: 1 }).lean();
    return collections.map(collection => ({
        id: String(collection._id), name: collection.name, size: collection.question_ids.length,
        saved: Boolean(questionId && collection.question_ids.some(id => String(id) === questionId)),
    }));
}

async function questionState(userId: string, questionId: string): Promise<StudyQuestionData> {
    const filter = { user_id: userId, question_id: questionId };
    const [bookmark, study, collections] = await Promise.all([
        Bookmark.exists(filter),
        StudyQuestion.findOne(filter).lean(),
        collectionsFor(userId, questionId),
    ]);
    return { bookmarked: Boolean(bookmark), note: study?.note || '', reviewDue: study?.review_due_at?.toISOString() || null, collections };
}

async function listStudyQuestions(userId: string, params: URLSearchParams) {
    const view = params.get('view') || 'bookmarks';
    const requestedPage = questionNumber(params.get('page')) || 1;
    const limit = 20;
    const filter = { user_id: userId };
    const collectionId = params.get('collection');
    let ids: Types.ObjectId[];
    if (view === 'collection') {
        if (!isQuestionId(collectionId)) throw new ApiError(400, 'Choose a collection');
        const collection = await StudyCollection.findOne({ ...filter, _id: collectionId }).lean();
        if (!collection) throw new ApiError(404, 'Collection not found');
        ids = collection.question_ids;
    } else if (view === 'mistakes') {
        const mistakes = await Attempt.aggregate<{ _id: Types.ObjectId }>([
            { $match: {
                user_id: new Types.ObjectId(userId), selected_option: { $ne: 'SKIPPED' },
                $or: [{ is_correct: false }, { is_assisted: { $ne: true } }],
            } },
            { $sort: { created_at: -1, _id: -1 } },
            { $group: { _id: '$question_id', correct: { $first: '$is_correct' } } },
            { $match: { correct: false } },
        ]);
        ids = mistakes.map(mistake => mistake._id);
    } else if (view === 'due' || view === 'revision') {
        ids = await StudyQuestion.find({
            ...filter, review_due_at: view === 'due' ? { $lte: new Date() } : { $exists: true },
        }).distinct('question_id');
    } else if (view === 'notes') {
        ids = await StudyQuestion.find({ ...filter, note: { $type: 'string', $ne: '' } }).distinct('question_id');
    } else if (view === 'bookmarks') {
        ids = await Bookmark.find(filter).distinct('question_id');
    } else {
        throw new ApiError(400, 'Unknown study list');
    }

    const { difficulty } = parsePracticeFilters(params);
    const questionFilter = { ...practiceQuestions, _id: { $in: ids }, ...(view === 'bookmarks' && difficulty ? { difficulty } : {}) };
    const total = await Question.countDocuments(questionFilter);
    const pages = Math.ceil(total / limit);
    const page = Math.min(requestedPage, Math.max(1, pages));
    const [questions, collections] = await Promise.all([
        Question.find(questionFilter).select('text pattern subject difficulty question_number source.exam source.year')
            .sort({ question_number: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
        collectionsFor(userId),
    ]);
    const [details, duplicates] = await Promise.all([
        StudyQuestion.find({ ...filter, question_id: { $in: questions.map(question => question._id) } }).lean(),
        duplicateQuestionNumbers(questions.map(question => question.question_number)),
    ]);
    const detailMap = new Map(details.map(detail => [String(detail.question_id), detail]));
    const data: StudyListItem[] = questions.map(question => {
        const id = String(question._id);
        const detail = detailMap.get(id);
        return {
            id, slug: questionSlug(question, duplicates), number: questionNumber(question.question_number),
            text: question.text, pattern: question.pattern, subject: question.subject, difficulty: question.difficulty,
            source: question.source ? { exam: question.source.exam, year: question.source.year } : undefined,
            note: detail?.note || '', reviewDue: detail?.review_due_at?.toISOString() || null,
        };
    });
    return { data, total, page, pages, collections };
}

export async function GET(req: NextRequest) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Sign in to see your study lists');
        const params = req.nextUrl.searchParams;
        const questionId = params.get('questionId');
        await dbConnect();
        if (questionId !== null) {
            if (!isQuestionId(questionId)) throw new ApiError(400, 'Invalid question ID');
            if (!await Question.exists({ ...practiceQuestions, _id: questionId })) throw new ApiError(404, 'Question not found');
            return NextResponse.json(await questionState(user.userId, questionId));
        }
        return NextResponse.json(await listStudyQuestions(user.userId, params));
    } catch (error) { return apiError(error); }
}

export async function POST(req: NextRequest) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Sign in to manage your study lists');
        const { action, questionId, collectionId, name, note, add, remembered } = (await req.json()) || {};
        await dbConnect();
        const owner = { user_id: user.userId };
        if (action === 'createCollection' || action === 'renameCollection') {
            if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) throw new ApiError(400, 'Enter a collection name of up to 80 characters');
            const cleanName = name.trim();
            const fields = { name: cleanName, name_key: cleanName.toLowerCase() };
            if (action === 'createCollection') await StudyCollection.create({ ...owner, ...fields });
            else {
                if (!isQuestionId(collectionId)) throw new ApiError(400, 'Invalid collection');
                const result = await StudyCollection.updateOne({ ...owner, _id: collectionId }, { $set: fields });
                if (!result.matchedCount) throw new ApiError(404, 'Collection not found');
            }
            return NextResponse.json({ collections: await collectionsFor(user.userId) });
        }
        if (action === 'deleteCollection') {
            if (!isQuestionId(collectionId)) throw new ApiError(400, 'Invalid collection');
            const result = await StudyCollection.deleteOne({ ...owner, _id: collectionId });
            if (!result.deletedCount) throw new ApiError(404, 'Collection not found');
            return NextResponse.json({ collections: await collectionsFor(user.userId) });
        }
        if (!isQuestionId(questionId)) throw new ApiError(400, 'Invalid question ID');
        if (!await Question.exists({ ...practiceQuestions, _id: questionId })) throw new ApiError(404, 'Question not found');
        const filter = { ...owner, question_id: questionId };
        if (action === 'bookmark') {
            if (typeof add !== 'boolean') throw new ApiError(400, 'Choose whether to bookmark this question');
            if (add) await Bookmark.updateOne(filter, { $setOnInsert: filter }, { upsert: true });
            else await Bookmark.deleteOne(filter);
        } else if (action === 'note') {
            if (typeof note !== 'string' || note.length > 4000) throw new ApiError(400, 'Notes must be at most 4,000 characters');
            if (note.trim()) await StudyQuestion.updateOne(filter, { $set: { note } }, { upsert: true });
            else await StudyQuestion.updateOne(filter, { $unset: { note: '' } });
        } else if (action === 'membership') {
            if (!isQuestionId(collectionId) || typeof add !== 'boolean') throw new ApiError(400, 'Invalid collection');
            const result = await StudyCollection.updateOne({ ...owner, _id: collectionId }, add
                ? { $addToSet: { question_ids: questionId } }
                : { $pull: { question_ids: new Types.ObjectId(questionId) } });
            if (!result.matchedCount) throw new ApiError(404, 'Collection not found');
        } else if (action === 'schedule') {
            if (typeof add !== 'boolean') throw new ApiError(400, 'Choose whether to add this question to revision');
            if (add) await StudyQuestion.updateOne(filter, {
                $min: { review_due_at: new Date() },
            }, { upsert: true });
            else await StudyQuestion.updateOne(filter, { $unset: { review_due_at: '', review_interval_days: '' } });
        } else if (action === 'review') {
            if (typeof remembered !== 'boolean') throw new ApiError(400, 'Choose a review result');
            const current = await StudyQuestion.findOne(filter).lean();
            if (!current?.review_due_at) throw new ApiError(409, 'Add this question to revision first');
            const interval = nextReviewInterval(current.review_interval_days || 0, remembered);
            const updated = await StudyQuestion.updateOne({ ...filter, review_due_at: current.review_due_at }, {
                $set: { review_interval_days: interval, review_due_at: new Date(Date.now() + interval * 86_400_000) },
            });
            if (!updated.matchedCount) throw new ApiError(409, 'This review has already changed. Refresh and try again.');
        } else {
            throw new ApiError(400, 'Unknown study action');
        }
        return NextResponse.json(await questionState(user.userId, questionId));
    } catch (error) {
        if ((error as { code?: number }).code === 11000) return apiError(new ApiError(409, 'This item already exists. Refresh and try again.'));
        return apiError(error);
    }
}
