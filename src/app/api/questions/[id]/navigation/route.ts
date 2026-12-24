import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import Question from '@/core/models/Question';
import { getCurrentUser } from '@/lib/auth';
import { ApiError, apiError } from '@/lib/api-error';
import { catalogFilter, catalogOrder, duplicateQuestionNumbers, findPracticeQuestion, questionSlug } from '@/lib/practice-catalog';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        await dbConnect();
        const [question, user] = await Promise.all([findPracticeQuestion(id), getCurrentUser()]);
        if (!question) throw new ApiError(404, 'Question not found');

        const filterParams = new URLSearchParams(req.nextUrl.searchParams);
        if (!filterParams.has('section')) filterParams.set('section', question.subject);
        const filter = await catalogFilter(filterParams, user?.userId);
        // The same stable ordering as the catalog. Fetch only narrow reference fields.
        const rows = await Question.find(filter).sort(catalogOrder).select('_id question_number').lean();
        const idString = String(question._id);
        const index = rows.findIndex(row => String(row._id) === idString);
        const previous = index > 0 ? rows[index - 1] : null;
        const next = index >= 0 ? rows[index + 1] : rows[0];
        const duplicates = await duplicateQuestionNumbers([previous?.question_number, next?.question_number]);
        return NextResponse.json({
            data: {
                previous: previous ? questionSlug(previous, duplicates) : null,
                next: next ? questionSlug(next, duplicates) : null,
                position: index < 0 ? null : index + 1,
                total: rows.length,
            },
        });
    } catch (error) { return apiError(error); }
}
