const { test } = require('node:test');
const assert = require('node:assert/strict');
const loader = require('./load-ts.cjs');

const id = '111111111111111111111111';
const q1 = '222222222222222222222222';
const q2 = '333333333333333333333333';
const uid = '444444444444444444444444';

const query = value => ({
    select() { return this; },
    session() { return this; },
    lean() { return this; },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
});

function fixture(overrides = {}) {
    const attempts = [];
    const activity = [];
    const user = { stats: { total_correct: 0, total_solved: 0, current_streak: 0, max_streak: 0 }, markModified() {}, async save() {} };
    const questions = [q1, q2].map(_id => ({ _id, options: [{ id: 'A' }, { id: 'B' }], correct_option: 'B', subject: 'QUANT', pattern: 'Algebra', difficulty: 'EASY' }));
    const session = {
        _id: id, user_id: uid, type: 'SPRINT', question_ids: [q1, q2], attempt_ids: [], question_status: [],
        current_index: 0, total_time_ms: 0, status: 'IN_PROGRESS', started_at: new Date(Date.now() - 1000),
        config: { time_limit_ms: 60_000 }, async save() {}, ...overrides,
    };
    let serial = Promise.resolve();
    const mocks = {
        mongoose: { connection: { transaction(fn) { const result = serial.then(() => fn({})); serial = result.catch(() => {}); return result; } } },
        '@/core/db/connect': async () => {},
        './practice-catalog': { practiceQuestions: {} },
        './practice-token': { verifyPracticeToken: () => false, issuePracticeToken: () => 'answer-token' },
        '@/core/models/Session': { findOne(filter) { return query(filter._id === id && filter.user_id === uid ? session : null); } },
        '@/core/models/Question': {
            findOne(filter) { return query(questions.find(question => question._id === filter._id)); },
            findById(questionId) { return query(questions.find(question => question._id === questionId)); },
            find(filter) { return query(questions.filter(question => filter._id.$in.includes(question._id))); },
        },
        '@/core/models/Attempt': {
            findOne(filter) { return query(attempts.find(attempt => Object.entries(filter).every(([key, value]) => attempt[key] === value))); },
            find(filter) { return query(attempts.filter(a => a.session_id === filter.session_id && a.user_id === filter.user_id)); },
            exists(filter) { return query(attempts.some(attempt => Object.entries(filter).every(([key, value]) => (
                value && typeof value === 'object' && '$ne' in value ? attempt[key] !== value.$ne : attempt[key] === value
            )))); },
            async create(rows) { const created = rows.map(row => ({ ...row, _id: String(attempts.length + 1) })); attempts.push(...created); return created; },
        },
        '@/core/models/User': { findById() { return query(user); } },
        '@/core/models/DailyActivity': { async updateOne(filter, update) { activity.push({ filter, update }); } },
    };
    const load = loader(mocks);
    return { ...load('src/lib/session-service.ts'), ...load('src/lib/practice-service.ts'), attempts, session, activity, user };
}

test('another user cannot submit, navigate, complete, timeout or abandon a session', async () => {
    const f = fixture();
    await assert.rejects(f.recordSessionAttempt('other', id, q1, 'B'), { status: 404 });
    await assert.rejects(f.updateSprintProgress('other', id, q1, { navigate: true }), { status: 404 });
    for (const action of ['complete', 'timeout', 'abandon']) await assert.rejects(f.finishSession('other', id, action), { status: 404 });
    assert.equal(f.attempts.length, 0);
    assert.equal(f.session.status, 'IN_PROGRESS');
});

test('validates question membership, options and session deadlines', async () => {
    const f = fixture();
    await assert.rejects(f.recordSessionAttempt(uid, 'bad-id', q1, 'A'), { status: 400 });
    await assert.rejects(f.recordSessionAttempt(uid, id, uid, 'A'), { status: 400 });
    await assert.rejects(f.recordSessionAttempt(uid, id, q1, 'FORGED'), { status: 400 });
    await assert.rejects(fixture({ started_at: new Date(Date.now() - 60_001) }).recordSessionAttempt(uid, id, q1, 'B'), { status: 410 });
    await assert.rejects(fixture({ status: 'COMPLETED' }).recordSessionAttempt(uid, id, q1, 'B'), { status: 409 });
    assert.equal(f.attempts.length, 0);
});

test('quick practice keeps ordered questions and immediate scoring', async () => {
    const f = fixture({ type: 'QUICK_PRACTICE' });
    await assert.rejects(f.recordSessionAttempt(uid, id, q2, 'A'), { status: 409 });
    await assert.rejects(f.finishSession(uid, id, 'complete'), { status: 409 });
    const result = await f.recordSessionAttempt(uid, id, q1, 'B');
    assert.equal(result.is_correct, true);
    assert.equal(result.current_index, 1);
    assert.equal(f.attempts.length, 1);
    assert.equal(fixture({ type: 'QUICK_PRACTICE' }).session.type, 'QUICK_PRACTICE');
    const { sessionExpired } = loader()('src/lib/session-rules.ts');
    assert.equal(sessionExpired({ started_at: new Date(0), config: { time_limit_ms: 0 } }), false);
});

test('quick practice counts a correct answer after a standard attempt as a retry', async () => {
    const f = fixture({ type: 'QUICK_PRACTICE' });
    const first = await f.savePracticeAnswer({ questionId: q1, optionSelected: 'A', requestId: 'first-standard-answer' }, uid);
    assert.equal(first.is_retry, false);
    const result = await f.recordSessionAttempt(uid, id, q1, 'B');
    assert.equal(result.is_correct, true);
    assert.equal(f.session.correct_count, 1);
    assert.equal(f.attempts.at(-1).is_retry, true);
    assert.equal(f.user.stats.total_correct, 0);
    assert.equal(f.user.stats.total_solved, 0);
    assert.equal(f.activity.some(row => row.update.$inc?.questions_correct), false);
});

test('standard practice counts answers after a session as retries and ignores skips', async () => {
    const f = fixture({ type: 'QUICK_PRACTICE' });
    await f.recordSessionAttempt(uid, id, q1, 'B');
    await f.recordSessionAttempt(uid, id, q2, 'SKIPPED');
    const repeated = await f.savePracticeAnswer({ questionId: q1, optionSelected: 'B', requestId: 'standard-answer-repeat' }, uid);
    const first = await f.savePracticeAnswer({ questionId: q2, optionSelected: 'B', requestId: 'standard-answer-first' }, uid);
    assert.equal(repeated.is_retry, true);
    assert.equal(first.is_retry, false);
    assert.equal(f.user.stats.total_correct, 2);
    assert.equal(f.user.stats.total_solved, 2);
    assert.equal(f.activity.filter(row => row.update.$inc?.questions_correct).length, 2);
});

test('sprint saves revisions, navigation, skips and flags without revealing answers', async () => {
    const f = fixture();
    const navigation = await f.updateSprintProgress(uid, id, q2, { navigate: true, flagged: true });
    assert.equal(navigation.current_index, 1);
    assert.ok(navigation.progress[0].time_ms >= 1000);
    const result = await f.recordSessionAttempt(uid, id, q2, 'B');
    assert.equal(result.is_correct, undefined);
    assert.equal(result.attempt_id, undefined);
    await f.recordSessionAttempt(uid, id, q2, 'SKIPPED');
    await f.recordSessionAttempt(uid, id, q2, 'A');
    assert.equal(f.attempts.length, 0);
    assert.equal(f.session.question_status[1].selected_option, 'A');
    assert.equal(f.session.question_status[1].flagged, true);
});

test('concurrent answer saves and finalization grade one answer once', async () => {
    const f = fixture();
    const results = await Promise.all(Array.from({ length: 8 }, () => f.recordSessionAttempt(uid, id, q1, 'B')));
    assert.ok(results.every(result => result.is_correct === undefined));
    await Promise.all(Array.from({ length: 8 }, () => f.finishSession(uid, id, 'complete')));
    assert.equal(f.attempts.length, 1);
    assert.equal(f.session.correct_count, 1);
    assert.equal(f.activity.filter(row => row.update.$inc?.sessions_completed).length, 1);
    await assert.rejects(f.recordSessionAttempt(uid, id, q1, 'A'), { status: 409 });
});

test('partial end is allowed and a premature timeout is rejected', async () => {
    const f = fixture();
    await assert.rejects(f.finishSession(uid, id, 'timeout'), { status: 409 });
    await f.finishSession(uid, id, 'complete');
    assert.equal(f.session.stats.not_attempted, 2);
});

test('completion distinguishes incorrect, skipped and unanswered questions', async () => {
    const f = fixture();
    await f.recordSessionAttempt(uid, id, q1, 'B');
    await f.recordSessionAttempt(uid, id, q2, 'SKIPPED');
    await f.finishSession(uid, id, 'complete');
    assert.equal(f.session.stats.correct, 1);
    assert.equal(f.session.stats.skipped, 1);
    assert.equal(f.session.stats.attempted, 1);
    assert.equal(f.session.stats.accuracy, 100);
    assert.equal(f.attempts.length, 1);
    assert.equal(f.session.stats.not_attempted, 0);
    await f.finishSession(uid, id, 'abandon');
    assert.equal(f.session.status, 'COMPLETED');
});

test('timeout keeps unanswered questions and records the original deadline', async () => {
    const f = fixture({ started_at: new Date(Date.now() - 65_000) });
    await f.finishSession(uid, id, 'timeout');
    assert.equal(f.session.expired, true);
    assert.equal(f.session.stats.not_attempted, 2);
    assert.equal(f.session.stats.total_time_ms, 60_000);
    assert.equal(f.session.completed_at.getTime(), f.session.started_at.getTime() + 60_000);
});

test('abandoned sprints retain review data without daily credit and retries are tagged', async () => {
    const abandoned = fixture();
    await abandoned.recordSessionAttempt(uid, id, q1, 'B');
    await abandoned.finishSession(uid, id, 'abandon');
    assert.equal(abandoned.session.stats.correct, 1);
    assert.equal(abandoned.attempts.length, 0);
    assert.equal(abandoned.activity.length, 0);
    const retried = fixture({ retry_of: 'original' });
    await retried.recordSessionAttempt(uid, id, q1, 'B');
    await retried.finishSession(uid, id, 'complete');
    assert.equal(retried.attempts[0].is_retry, true);
    assert.equal(retried.user.stats.total_correct, 0);
});

test('scoring and retry subsets use explicit sprint rules', () => {
    const { sprintScore, retryStatuses } = loader()('src/lib/session-rules.ts');
    assert.deepEqual(sprintScore(1, 3, 5), { marks: 2, max_marks: 10, penalty: 0 });
    assert.deepEqual(sprintScore(1, 3, 5, 0.35), { marks: 0.95, max_marks: 10, penalty: 0.35 });
    assert.deepEqual(retryStatuses('wrong'), ['INCORRECT']);
    assert.deepEqual(retryStatuses('skipped'), ['SKIPPED', 'NOT_ATTEMPTED']);
});

test('sprint filters preserve multiple years, topics, difficulties and configurable time', () => {
    const { parseSprintConfig, buildSprintPool } = loader()('src/lib/sprint-pool.ts');
    const config = parseSprintConfig({ subject: 'QUANT', topics: ['Algebra', 'Percentage'], years: [2023, 2024], difficulties: ['EASY', 'HARD'], questionCount: 10, timeLimitSeconds: 360 });
    const pool = buildSprintPool(config);
    assert.equal(config.penalty, 0);
    assert.equal(config.timeLimitSeconds, 360);
    assert.deepEqual(pool['source.year'].$in, [2023, 2024]);
    assert.deepEqual(pool.difficulty.$in, ['EASY', 'HARD']);
    assert.ok(pool.pattern.$in.includes('algebra'));
    assert.ok(pool.pattern.$in.includes('percentage'));
    assert.ok(pool['source.exam'].test('SSC_CGL_2024'));
    assert.throws(() => parseSprintConfig({ subject: 'QUANT', questionCount: 10, penalty: -1 }), { status: 400 });
});
