import { NextRequest, NextResponse } from 'next/server';
import { apiError } from '@/lib/api-error';
import { getCurrentUser } from '@/lib/auth';
import { catalogPage } from '@/lib/practice-catalog';

export async function GET(req: NextRequest) {
    try {
        const user = await getCurrentUser();
        return NextResponse.json(await catalogPage(req.nextUrl.searchParams, user?.userId));
    } catch (error) { return apiError(error); }
}
