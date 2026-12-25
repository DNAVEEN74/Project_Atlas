import { createHash } from 'node:crypto';
import { z } from 'zod';
import { mediaLocation } from '@/lib/question-media';

export const MAX_IMPORT_ROWS = 2000;
export const MAX_IMPORT_BYTES = 8 * 1024 * 1024;
const optionIds = ['A', 'B', 'C', 'D'] as const;
const optionId = z.enum(optionIds);
const text = (max: number) => z.string().trim().max(max);

function isHttpsImage(value: string) {
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password;
    } catch {
        return false;
    }
}

const image = text(800).refine(value => !value || mediaLocation(value) || isHttpsImage(value), 'Use a valid image reference').optional().default('');
const option = z.object({ id: optionId, text: text(6000), image }).refine(
    value => value.text || value.image,
    'Provide option text or an image',
);
const options = z.array(option).length(4).refine(
    values => values.every((value, index) => value.id === optionIds[index]),
    'Provide four options in A, B, C, D order',
);
const questionFields = z.object({
    text: text(16000),
    image,
    options,
    correct_option: optionId,
    subject: z.enum(['QUANT', 'REASONING']),
    topic: text(120).optional().default(''),
    subtopic: text(120).optional().default(''),
    pattern: text(120).min(1).regex(/^[a-z0-9]+(?:_[a-z0-9]+)*$/),
    difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
    hint: text(20000).optional(),
    solution: text(20000).optional().default(''),
});
export const questionContent = questionFields.refine(value => value.text || value.image, 'Provide a prompt or an image');
const source = z.object({
    exam: text(120).regex(/^SSC[\s_]+CGL(?:[\s_]|$)/i),
    year: z.number().int().min(2019).max(2024),
    shift: text(140).min(1),
    file_name: text(240).regex(/^[^/\\]+\.pdf$/i).optional(),
    question_id: text(40).regex(/^\d{6,}$/).optional(),
    question_number: z.number().int().positive().optional(),
    pages: z.array(z.number().int().positive()).min(1).max(5).optional(),
});
const proof = z.object({
    status: z.literal('verified'),
    method: z.literal('source_answer_marker'),
    page: z.number().int().positive(),
    marker: z.enum(['1.', '2.', '3.', '4.']),
    marker_color: z.literal('green'),
});
const importQuestion = questionFields.extend({ source, verification: proof.optional() }).superRefine((row, ctx) => {
    if (!row.text && !row.image) ctx.addIssue({ code: 'custom', path: ['text'], message: 'Provide a prompt or an image' });
    if ([row.image, ...row.options.map(item => item.image)].some(value => value && isHttpsImage(value))) {
        ctx.addIssue({ code: 'custom', path: ['image'], message: 'Bulk import images must be local review assets' });
    }
    if (row.verification && (
        !row.source.question_id || !row.source.file_name || !row.source.pages?.includes(row.verification.page)
        || row.verification.marker !== `${optionIds.indexOf(row.correct_option) + 1}.`
    )) ctx.addIssue({ code: 'custom', path: ['verification'], message: 'The supplied PDF marker does not match the answer or source page' });
});

export type ImportQuestion = z.infer<typeof importQuestion>;
export type QuestionContent = z.infer<typeof questionContent>;
export function storableQuestion<T extends QuestionContent>(row: T) {
    const assetPath = (value: string) => mediaLocation(value)?.url ?? value;
    return {
        ...row,
        image: assetPath(row.image),
        options: row.options.map(item => ({
            ...item,
            image: assetPath(item.image),
        })),
    };
}

export const editRequest = z.discriminatedUnion('action', [
    z.object({ action: z.literal('edit'), version: z.number().int().nonnegative(), content: questionContent }).strict(),
    z.object({ action: z.enum(['approve', 'archive', 'restore']), version: z.number().int().nonnegative() }).strict(),
]);

type Identity = {
    text: string;
    image?: string;
    subject: string;
    options: readonly { text: string; image?: string }[];
};

function normalized(value = '') {
    return value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function questionFingerprint(row: Identity) {
    const itemKey = (item: { text: string; image?: string }) => [
        normalized(item.text),
        item.image ? mediaLocation(item.image)?.url ?? item.image : '',
    ].join('\u0000');
    const content = JSON.stringify([row.subject, itemKey(row), row.options.map(itemKey).sort()]);
    return createHash('sha256').update(content).digest('hex');
}

export async function readImportPayload(request: Request) {
    if (!request.body) throw new Error('Select a JSON file');
    const body = request.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let size = 0;
    let input = '';
    try {
        while (true) {
            const { done, value } = await body.read();
            if (done) break;
            size += value.length;
            if (size > MAX_IMPORT_BYTES) {
                await body.cancel();
                throw new Error('JSON file exceeds 8 MB');
            }
            input += decoder.decode(value, { stream: true });
        }
        return JSON.parse(input + decoder.decode()) as unknown;
    } finally {
        body.releaseLock();
    }
}

export function parseQuestionBatch(payload: unknown) {
    const envelope = Array.isArray(payload) ? { questions: payload, mode: 'preview' } : payload;
    const batch = z.object({
        mode: z.enum(['preview', 'import']).default('preview'),
        questions: z.array(z.unknown()).min(1).max(MAX_IMPORT_ROWS),
    }).safeParse(envelope);
    if (!batch.success) return { error: `Supply an array of 1 to ${MAX_IMPORT_ROWS} questions`, mode: 'preview' as const, rows: [], issues: [] };
    const rows: { row: number; data: ImportQuestion }[] = [];
    const issues: { row: number; path: string; message: string }[] = [];
    batch.data.questions.forEach((raw, index) => {
        const result = importQuestion.safeParse(raw);
        if (result.success) rows.push({ row: index + 1, data: result.data });
        else for (const issue of result.error.issues) {
            issues.push({ row: index + 1, path: issue.path.join('.'), message: issue.message });
        }
    });
    return { mode: batch.data.mode, rows, issues, error: null };
}
