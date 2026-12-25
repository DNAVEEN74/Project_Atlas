import { access } from 'node:fs/promises';
import { NextResponse } from 'next/server';
import Question from '@/core/models/Question';
import { editRequest, questionContent, storableQuestion } from '@/lib/admin-question';
import { requireContentReviewer } from '@/lib/auth';
import { mediaLocation } from '@/lib/question-media';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const auth = await requireContentReviewer();
        if (auth.error) return auth.error;
        const { id } = await params;
        const input = editRequest.safeParse(await request.json().catch(() => null));
        if (!/^[0-9a-f]{24}$/i.test(id) || !input.success) {
            return NextResponse.json({ error: input.error?.issues[0]?.message ?? 'Invalid question update' }, { status: 400 });
        }
        const update = input.data;
        if (update.action !== 'edit' && auth.role !== 'ADMIN') {
            return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
        }
        const current = await Question.findById(id).lean();
        if (!current) return NextResponse.json({ error: 'Question not found' }, { status: 404 });
        if (update.action === 'edit' && auth.role !== 'ADMIN' && (current.is_live || current.archived_at)) {
            return NextResponse.json({ error: 'Content reviewers may edit drafts' }, { status: 403 });
        }
        if (current.archived_at && update.action !== 'restore' && update.action !== 'archive') {
            return NextResponse.json({ error: 'Restore this question before editing or approving it' }, { status: 409 });
        }
        if (update.action === 'approve') {
            const result = questionContent.safeParse(current);
            if (!result.success || current.pattern === 'unclassified') {
                return NextResponse.json({ error: 'Complete the question and assign a pattern before approval' }, { status: 422 });
            }
            for (const value of [current.image, ...current.options.map(option => option.image)]) {
                const media = value ? mediaLocation(value) : null;
                if (media && !await access(media.pathname).then(() => true, () => false)) {
                    return NextResponse.json({ error: 'A referenced review image is missing' }, { status: 422 });
                }
            }
        }
        const changes = update.action === 'edit'
            ? { ...storableQuestion(update.content), is_live: false, needs_review: true }
            : update.action === 'approve'
                ? { is_live: true, needs_review: false, needs_image_review: false, archived_at: null }
                : { is_live: false, needs_review: update.action === 'restore', archived_at: update.action === 'archive' ? new Date() : null };
        const version = update.version ? { __v: update.version } : { $or: [{ __v: 0 }, { __v: { $exists: false } }] };
        const question = await Question.findOneAndUpdate({ _id: id, ...version }, {
            $set: changes,
            $inc: { __v: 1 },
            ...(update.action === 'edit' && update.content.correct_option !== current.correct_option ? { $unset: { verification: '' } } : {}),
        }, { new: true, runValidators: true }).lean();
        if (!question) return NextResponse.json({ error: 'This question changed. Refresh the queue and try again.' }, { status: 409 });
        return NextResponse.json({ question });
    } catch (error) {
        console.error('Question review update failed', error);
        return NextResponse.json({ error: 'Unable to update the question' }, { status: 500 });
    }
}
