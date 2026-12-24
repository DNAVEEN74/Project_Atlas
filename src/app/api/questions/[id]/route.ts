import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import { ApiError, apiError } from '@/lib/api-error';
import { duplicateQuestionNumbers, findPracticeQuestion, questionSlug } from '@/lib/practice-catalog';
import { publicQuestion } from '@/lib/practice';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        await dbConnect();
        const question = await findPracticeQuestion(id);
        if (!question) throw new ApiError(404, 'Question not found');
        const duplicates = await duplicateQuestionNumbers([question.question_number]);
        return NextResponse.json({ data: publicQuestion(question, questionSlug(question, duplicates)) });
    } catch (error) { return apiError(error); }
}
