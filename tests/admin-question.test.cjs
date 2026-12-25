const test = require('node:test');
const assert = require('node:assert/strict');
const loader = require('./load-ts.cjs');

const image = `/pyq/aa/${'a'.repeat(64)}.png`;
const question = {
    text: '',
    image,
    options: ['A', 'B', 'C', 'D'].map(id => ({ id, text: id })),
    correct_option: 'B',
    hint: ' Compare the common terms. ',
    solution: ' Cancel the common terms and select B. ',
    subject: 'QUANT',
    pattern: 'geometry',
    difficulty: 'MEDIUM',
    source: { exam: 'SSC CGL 2024', year: 2024, shift: 'Tier 1', file_name: 'test.pdf', pages: [2], question_id: '123456' },
    verification: { method: 'source_answer_marker', status: 'verified', marker_color: 'green', page: 2, marker: '2.' },
};

test('imports image-only rows as drafts and validates source proof and ordered options', () => {
    const { parseQuestionBatch, storableQuestion, questionFingerprint } = loader()('src/lib/admin-question.ts');
    const parsed = parseQuestionBatch([{ ...question, is_live: true }]);
    assert.equal(parsed.mode, 'preview');
    assert.equal(parsed.rows.length, 1);
    assert.equal(parsed.rows[0].data.is_live, undefined);
    const draft = storableQuestion(parsed.rows[0].data);
    assert.equal(draft.text, '');
    assert.equal(draft.hint, 'Compare the common terms.');
    assert.equal(draft.solution, 'Cancel the common terms and select B.');
    assert.match(draft.image, /^\/api\/question-media\//);
    assert.equal(questionFingerprint(draft), questionFingerprint(question));
    const invalid = parseQuestionBatch([{
        ...question, options: [...question.options].reverse(), correct_option: 'D', image: '/pyq/../../.env',
    }]);
    assert.equal(invalid.rows.length, 0);
    assert.deepEqual(invalid.issues.map(issue => issue.path).sort(), ['image', 'options', 'verification']);
});

test('a content reviewer can save a hint and solution on a draft', async () => {
    let changes;
    const { PATCH } = loader({
        '@/lib/auth': { requireContentReviewer: async () => ({ role: 'CONTENT_REVIEWER', error: null }) },
        '@/core/models/Question': {
            findById: () => ({ lean: async () => ({ ...question, is_live: false }) }),
            findOneAndUpdate: (_filter, update) => {
                changes = update.$set;
                return { lean: async () => ({ ...question, ...changes }) };
            },
        },
        'next/server': { NextResponse: Response },
    })('src/app/api/admin/questions/[id]/route.ts');
    const response = await PATCH(new Request('http://localhost', {
        method: 'PATCH', body: JSON.stringify({ action: 'edit', version: 0, content: question }),
    }), { params: Promise.resolve({ id: 'a'.repeat(24) }) });
    assert.equal(response.status, 200);
    assert.equal(changes.hint, 'Compare the common terms.');
    assert.equal(changes.solution, 'Cancel the common terms and select B.');
    assert.equal(changes.is_live, false);
});

test('a content reviewer cannot approve a draft', async () => {
    const { PATCH } = loader({
        '@/lib/auth': { requireContentReviewer: async () => ({ role: 'CONTENT_REVIEWER', error: null }) },
        '@/core/models/Question': { findById() { assert.fail('approval must stop before reading the question'); } },
        'next/server': { NextResponse: Response },
    })('src/app/api/admin/questions/[id]/route.ts');
    const response = await PATCH(new Request('http://localhost', { method: 'PATCH', body: '{"action":"approve","version":0}' }),
        { params: Promise.resolve({ id: 'a'.repeat(24) }) });
    assert.equal(response.status, 403);
});

test('bulk import previews without reserving question numbers or writing drafts', async () => {
    const { POST } = loader({
        '@/lib/auth': { requireAdmin: async () => ({ error: null }) },
        '@/core/db/connect': async () => {},
        '@/core/models/Question': {
            find: () => ({ select: () => ({ lean: () => ({ cursor: async function* () {} }) }) }),
            bulkWrite() { assert.fail('preview must never write drafts'); },
        },
        'next/server': { NextResponse: Response },
    })('src/app/api/admin/questions/import/route.ts');
    const response = await POST(new Request('http://localhost', { method: 'POST', body: JSON.stringify([question, question]) }));
    assert.equal(response.status, 200);
    const digest = await response.json();
    assert.equal(digest.eligible, 1);
    assert.deepEqual(digest.duplicateRows, [2]);
    assert.equal(digest.created, 0);
});
