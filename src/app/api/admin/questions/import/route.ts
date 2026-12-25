import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import Question from '@/core/models/Question';
import { requireAdmin } from '@/lib/auth';
import { parseQuestionBatch, questionFingerprint, readImportPayload, storableQuestion } from '@/lib/admin-question';

export async function POST(request: Request) {
    try {
        const { error } = await requireAdmin();
        if (error) return error;
        let payload: unknown;
        try {
            payload = await readImportPayload(request);
        } catch {
            return NextResponse.json({ error: 'Select a valid UTF-8 JSON file up to 8 MB' }, { status: 400 });
        }
        const batch = parseQuestionBatch(payload);
        if (batch.error) return NextResponse.json({ error: batch.error }, { status: 400 });

        await dbConnect();
        const known = new Set<string>();
        const knownIds = new Set<string>();
        const legacy = Question.find().select('text image subject options.text options.image source.question_id import_key').lean().cursor();
        for await (const row of legacy) {
            known.add(row.import_key ?? questionFingerprint(row));
            if (row.source?.question_id) knownIds.add(row.source.question_id);
        }
        const duplicateRows: number[] = [];
        const drafts = batch.rows.flatMap(({ row, data }) => {
            const import_key = questionFingerprint(data);
            const sourceId = data.source.question_id;
            if (known.has(import_key) || (sourceId && knownIds.has(sourceId))) {
                duplicateRows.push(row);
                return [];
            }
            known.add(import_key);
            if (sourceId) knownIds.add(sourceId);
            return [{
                ...storableQuestion(data),
                import_key,
                ...(sourceId ? { import_source_key: sourceId } : {}),
                is_live: false,
                needs_review: true,
                needs_image_review: false,
            }];
        });
        const summary = { mode: batch.mode, eligible: drafts.length, duplicateRows, invalidRows: batch.issues, created: 0 };
        if (batch.mode === 'preview' || batch.issues.length || !drafts.length) {
            return NextResponse.json(summary, { status: batch.mode === 'import' && batch.issues.length ? 422 : 200 });
        }

        // The dedicated counter serializes number reservations across simultaneous batch imports.
        const maximum = await Question.findOne({ question_number: { $gt: 0 } })
            .select('question_number').sort({ question_number: -1 }).lean();
        const counter = await mongoose.connection.collection<{ _id: string; value: number }>('app_counters').findOneAndUpdate(
            { _id: 'question_number' },
            [{
                $set: {
                    value: {
                        $add: [{ $max: [{ $ifNull: ['$value', 0] }, maximum?.question_number ?? 0] }, drafts.length],
                    },
                },
            }],
            { upsert: true, returnDocument: 'after' },
        );
        if (!counter) return NextResponse.json({ error: 'Unable to reserve question numbers' }, { status: 500 });
        const first = counter.value - drafts.length + 1;
        const result = await Question.bulkWrite(drafts.map((draft, index) => ({
            updateOne: {
                filter: { $or: [{ import_key: draft.import_key }, ...(draft.import_source_key ? [{ import_source_key: draft.import_source_key }] : [])] },
                update: { $setOnInsert: { ...draft, question_number: first + index } },
                upsert: true,
            },
        })), { ordered: false });
        return NextResponse.json({ ...summary, created: result.upsertedCount }, { status: 201 });
    } catch (error) {
        if ((error as { code?: number }).code === 11000) {
            return NextResponse.json({ error: 'Another import added a matching draft. Preview the file again before retrying.' }, { status: 409 });
        }
        console.error('Question import failed', error);
        return NextResponse.json({ error: 'Unable to process this question batch' }, { status: 500 });
    }
}
