import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { apiError, ApiError } from '@/lib/api-error';
import { recordSessionAttempt, finishSession } from '@/lib/session-service';
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Authentication required');
        const { id } = await params;
        const body = await req.json();
        const result = await recordSessionAttempt(user.userId, id, body.question_id, body.selected_option);
        return NextResponse.json(result);
    } catch (error) { return apiError(error); }
}
