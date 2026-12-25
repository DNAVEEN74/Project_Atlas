import { NextRequest, NextResponse } from 'next/server';
import type { QueryFilter } from 'mongoose';
import Question, { type IQuestion } from '@/core/models/Question';
import { requireContentReviewer } from '@/lib/auth';
import { publishedQuestions } from '@/lib/published';

export async function GET(request: NextRequest) {
    try {
        const { error } = await requireContentReviewer();
        if (error) return error;
        const query = request.nextUrl.searchParams;
        const state = query.get('state') ?? 'draft';
        const filter: QueryFilter<IQuestion> = {};
        if (state === 'archived') filter.archived_at = { $ne: null };
        else if (state === 'published') Object.assign(filter, publishedQuestions);
        else if (state === 'draft') {
            filter.archived_at = null;
            filter.$or = [{ is_live: { $ne: true } }, { needs_review: true }, { needs_image_review: true }];
        } else if (state !== 'all') return NextResponse.json({ error: 'Invalid review status' }, { status: 400 });
        const subject = query.get('subject');
        if (subject === 'QUANT' || subject === 'REASONING') filter.subject = subject;
        const id = query.get('question');
        if (id) {
            if (!/^[0-9a-f]{24}$/i.test(id)) return NextResponse.json({ error: 'Invalid question ID' }, { status: 400 });
            filter._id = id;
        }
        const limit = 20;
        const total = await Question.countDocuments(filter);
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const requested = Number(query.get('page'));
        const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, totalPages) : 1;
        const questions = await Question.find(filter).sort({ 'source.year': -1, question_number: 1, _id: 1 })
            .skip((page - 1) * limit).limit(limit).lean();
        return NextResponse.json({ questions, pagination: { total, totalPages, page } });
    } catch (error) {
        console.error('Question review list failed', error);
        return NextResponse.json({ error: 'Unable to load the question queue' }, { status: 500 });
    }
}
