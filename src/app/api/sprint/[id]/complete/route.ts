import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { apiError, ApiError } from '@/lib/api-error';
import { recordSessionAttempt, finishSession } from '@/lib/session-service';
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const user = await getCurrentUser();
        if (!user) throw new ApiError(401, 'Authentication required');
        const { id } = await params;
        const result = await finishSession(user.userId, id, 'complete');
        return NextResponse.json(result);
    } catch (error) { return apiError(error); }
}
