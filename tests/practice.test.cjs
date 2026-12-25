const assert = require('node:assert/strict');
const { test } = require('node:test');
const load = require('./load-ts.cjs')();
const {
    escapeSearch, isQuestionId, parsePracticeFilters, practiceDate, practiceTime,
    publicQuestion, questionNumber,
} = load('src/lib/practice.ts');
const { issuePracticeToken, verifyPracticeToken } = load('src/lib/practice-token.ts');
const { nextReviewInterval } = load('src/lib/study.ts');
const { getQuestionHint } = load('src/lib/question-hint.ts');

test('catalog accepts bounded filter values and searches metacharacters literally', () => {
    const filters = parsePracticeFilters(new URLSearchParams('section=QUANT&year=2024&difficulty=MEDIUM&pattern=algebra&pattern=algebra&pattern=percentage&pattern=%2A&filter=wrong&query=%5Bx%2By%5D'));
    assert.deepEqual(filters.topics, ['algebra', 'percentage']);
    assert.equal(filters.year, 2024);
    assert.equal(filters.subject, 'QUANT');
    assert.equal(filters.status, 'wrong');
    const search = new RegExp(escapeSearch(filters.search));
    assert.equal(search.test('[x+y]'), true);
    assert.equal(search.test('xxxxxxy'), false);
    assert.equal(questionNumber('00042'), 42);
    assert.equal(questionNumber('2e3'), null);
    assert.equal(isQuestionId('0'.repeat(24)), true);
});

test('public question data includes image choices and hides hints, solutions and grading keys', () => {
    const data = publicQuestion({
        _id: 'abc', question_number: 12, text: '', image: '/diagram.png',
        options: [{ id: 'A', text: '', image: '/option.png', _id: 'private' }],
        pattern: 'geometry', subject: 'QUANT', difficulty: 'MEDIUM',
        source: { exam: 'SSC CGL', year: 2024, shift: 'Tier 1', file_name: 'internal' },
        hint: 'Try a right triangle', correct_option: 'A', solution: 'worked answer',
        stats: { attempt_count: 100 },
    }, '12');
    assert.equal(data.options[0].image, '/option.png');
    assert.equal(data.hasHint, true);
    for (const key of ['correct_option', 'solution', 'stats', 'hint']) assert.equal(Object.hasOwn(data, key), false);
    assert.equal(Object.hasOwn(data.source, 'file_name'), false);
    assert.equal(Object.hasOwn(data.options[0], '_id'), false);
});

test('practice advertises and reveals the same topic hint when an editor has not supplied one', async () => {
    const question = {
        _id: 'abc', text: '', options: [], image: '/figure.png', pattern: 'paper_cutting',
        subject: 'REASONING', difficulty: 'MEDIUM', source: { exam: 'SSC CGL', year: 2024, shift: 'Tier 1' },
        hint: '  ',
    };
    const expected = getQuestionHint(question);
    assert.match(expected, /fold.*Reflect/);
    assert.match(getQuestionHint({ subject: 'QUANT', pattern: 'percentage' }), /base.*percentage/);
    assert.equal(getQuestionHint({ ...question, hint: '  Check the closest crease.  ' }), 'Check the closest crease.');
    assert.equal(publicQuestion(question, 'abc').hasHint, true);
    assert.equal(publicQuestion({ ...question, pattern: 'unclassified' }, 'abc').hasHint, false);
    assert.equal(getQuestionHint({ ...question, pattern: 'constructor' }), null);

    const { POST } = require('./load-ts.cjs')({
        '@/core/db/connect': async () => {},
        '@/lib/auth': { getCurrentUser: async () => null },
        '@/lib/practice-catalog': { findPracticeQuestion: async () => question },
        '@/lib/practice-token': { issuePracticeToken: () => 'hint-token' },
        'next/server': { NextResponse: Response },
    })('src/app/api/questions/[id]/reveal/route.ts');
    const response = await POST(new Request('https://example.test/reveal', {
        method: 'POST', body: JSON.stringify({ action: 'hint' }),
    }), { params: Promise.resolve({ id: 'abc' }) });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { hint: expected, hintToken: 'hint-token' });
});

test('practice uses UTC for activity and bounds stopwatch input', () => {
    assert.equal(practiceDate(Date.parse('2024-10-12T00:30:00+05:30')), '2024-10-11');
    assert.equal(practiceTime(-1), 0);
    assert.equal(practiceTime('20000'), 0);
    assert.equal(practiceTime(86_400_001), 86_400_000);
    assert.equal(practiceTime(4200.49), 4200);
});

test('reveal and assistance tokens are signed and bound to action, identity and question', () => {
    const previous = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'test-signing-secret-only-for-practice-tests';
    try {
        const token = issuePracticeToken('answer', 'q1', 'user1');
        assert.equal(verifyPracticeToken(token, 'answer', 'q1', 'user1'), true);
        assert.equal(verifyPracticeToken(token, 'answer', 'q2', 'user1'), false);
        assert.equal(verifyPracticeToken(token, 'answer', 'q1', 'user2'), false);
        assert.equal(verifyPracticeToken(token, 'answer', 'q1'), false);
        assert.equal(verifyPracticeToken(token, 'solution', 'q1', 'user1'), false);
        assert.throws(() => require('jsonwebtoken').verify(token, process.env.JWT_SECRET));
        const guest = issuePracticeToken('answer', 'q1');
        assert.equal(verifyPracticeToken(guest, 'answer', 'q1'), true);
    } finally {
        if (previous === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = previous;
    }
});

test('image-only stems and options pass model validation while empty content without a diagram fails', () => {
    const Question = load('src/core/models/Question.ts').default;
    const fields = {
        text: '', image: '/pyq/stem.png',
        options: [{ id: 'A', text: '', image: '/pyq/choice.png' }],
        correct_option: 'A', subject: 'REASONING', pattern: 'analogy', difficulty: 'MEDIUM',
        source: { exam: 'SSC CGL', year: 2024, shift: 'Tier 1' },
    };
    assert.equal(new Question(fields).validateSync(), undefined);
    assert.ok(new Question({ ...fields, image: undefined }).validateSync().errors.text);
    assert.ok(new Question({ ...fields, options: [{ id: 'A', text: '' }] }).validateSync().errors['options.0.text']);
});

test('spaced reviews use a one-day gap after a miss and cap successful streak intervals', () => {
    assert.equal(nextReviewInterval(0, true), 2);
    assert.equal(nextReviewInterval(4, true), 8);
    assert.equal(nextReviewInterval(16, true), 30);
    assert.equal(nextReviewInterval(30, false), 1);
});

test('unauthenticated study requests fail before reaching any personal model', async () => {
    const mockLoader = require('./load-ts.cjs')({
        '@/lib/auth': { getCurrentUser: async () => null },
        '@/core/db/connect': () => { throw new Error('Anonymous request reached the database'); },
    });
    const { GET, POST } = mockLoader('src/app/api/study/route.ts');
    assert.equal((await GET(new Request('https://example.test/api/study'))).status, 401);
    assert.equal((await POST(new Request('https://example.test/api/study', { method: 'POST' }))).status, 401);
});
