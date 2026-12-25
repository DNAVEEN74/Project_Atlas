import { NextResponse } from 'next/server';
import { accountExport, authorizeDataRequest, deleteAccount } from '@/lib/account';
import { ApiError, apiError } from '@/lib/api-error';
import { clearAuthCookie } from '@/lib/auth';

export async function POST(req: Request) {
    try {
        const result = await authorizeDataRequest(req);
        if (result.response) return result.response;
        const data = await accountExport(String(result.account._id));
        return NextResponse.json(data, {
            headers: {
                'Content-Disposition': 'attachment; filename="prepleague-data.json"',
                'Cache-Control': 'private, no-store',
            },
        });
    } catch (error) { return apiError(error); }
}

export async function DELETE(req: Request) {
    try {
        const result = await authorizeDataRequest(req);
        if (result.response) return result.response;
        if (result.confirm !== 'DELETE') throw new ApiError(400, 'Type DELETE to confirm account deletion');
        await deleteAccount(result.account);
        await clearAuthCookie();
        return NextResponse.json({ success: true });
    } catch (error) { return apiError(error); }
}
