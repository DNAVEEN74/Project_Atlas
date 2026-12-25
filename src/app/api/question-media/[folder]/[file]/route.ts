import { readFile } from 'node:fs/promises';
import { NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import Question from '@/core/models/Question';
import { requireContentReviewer } from '@/lib/auth';
import { publishedQuestions } from '@/lib/published';
import { mediaLocation } from '@/lib/question-media';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ folder: string; file: string }> }) {
    const { folder, file } = await params;
    const location = mediaLocation(`/api/question-media/${folder}/${file}`);
    const missing = () => new NextResponse(null, { status: 404 });
    if (!location) return missing();
    try {
        const { error } = await requireContentReviewer();
        if (error) {
            await dbConnect();
            if (!await Question.exists({
                ...publishedQuestions,
                $or: [{ image: location.url }, { 'options.image': location.url }],
            })) return missing();
        }
        const buffer = await readFile(location.pathname);
        return new NextResponse(new Uint8Array(buffer), { headers: {
            'Content-Type': location.contentType,
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
        } });
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return missing();
        console.error('Question media could not be read', error);
        return new NextResponse(null, { status: 500 });
    }
}
