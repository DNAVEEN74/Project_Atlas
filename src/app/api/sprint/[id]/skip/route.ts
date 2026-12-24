import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { apiError, ApiError } from '@/lib/api-error';
import { recordSessionAttempt } from '@/lib/session-service';
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Authentication required');
        const { id } = await params;
        const body = await req.json().catch(() => null);
        if (!body) throw new ApiError(400, 'Choose a valid question');
        const result = await recordSessionAttempt(user.userId, id, body.question_id, 'SKIPPED');
        return NextResponse.json(result);
    } catch (error) { return apiError(error); }
}
