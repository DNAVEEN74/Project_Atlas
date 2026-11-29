import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import Report from '@/core/models/Report';
import { ApiError, apiError } from '@/lib/api-error';
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { error } = await requireAdmin();
        if (error) return error;
        const { id } = await params;
        const { status, admin_notes, previousStatus } = await req.json();
        if (!/^[a-f\d]{24}$/i.test(id) || !['PENDING','REVIEWED','RESOLVED','DISMISSED'].includes(status) || typeof admin_notes !== 'string' || admin_notes.length > 2000 || !['PENDING','REVIEWED','RESOLVED','DISMISSED'].includes(previousStatus)) throw new ApiError(400, 'Invalid report update');
        const report = await Report.findOneAndUpdate({ _id: id, status: previousStatus }, { $set: { status, admin_notes: admin_notes.trim() } }, { new: true, runValidators: true });
        if (!report) throw new ApiError(409, 'Report changed or no longer exists. Refresh the queue.');
        return NextResponse.json({ success: true, report });
    } catch (error) { return apiError(error); }
}
