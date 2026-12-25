import { NextRequest, NextResponse } from 'next/server';
import { requireContentReviewer } from '@/lib/auth';
import Question from '@/core/models/Question';
import { rateLimit } from '@/lib/rate-limit';
import { validateImage } from '@/lib/upload-validation';
import { storeQuestionMedia } from '@/lib/question-media';

export async function POST(request: NextRequest) {
    try {
        const { user, role, error } = await requireContentReviewer();
        if (error) return error;
        const blocked = await rateLimit(`upload:${user.userId}`, 60, 60_000);
        if (blocked) return blocked;
        const formData = await request.formData();
        const file = formData.get('file') as File;
        const questionId = formData.get('questionId');
        const type = formData.get('type');
        const optionId = formData.get('optionId');

        if (!file || !questionId || !type) {
            return NextResponse.json(
                { error: 'Missing required fields: file, questionId, type' },
                { status: 400 }
            );
        }

        if (typeof questionId !== 'string' || !/^[a-f\d]{24}$/i.test(questionId)
            || (type !== 'question' && type !== 'option')
            || (type === 'option' && (typeof optionId !== 'string' || !/^[A-D]$/.test(optionId)))) {
            return NextResponse.json({ error: 'Invalid image destination' }, { status: 400 });
        }
        const target = await Question.findById(questionId).select('is_live archived_at').lean();
        if (!target) return NextResponse.json({ error: 'Question not found' }, { status: 404 });
        if (target.archived_at || (target.is_live && role !== 'ADMIN')) {
            return NextResponse.json({ error: 'Draft editing access required' }, { status: 403 });
        }
        const imageError = await validateImage(file);
        if (imageError) return NextResponse.json({ error: imageError }, { status: 400 });
        return NextResponse.json({
            success: true,
            url: await storeQuestionMedia(file),
        });
    } catch (error) {
        console.error('Upload API error:', error);
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        );
    }
}
