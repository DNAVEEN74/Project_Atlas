const { test } = require('node:test');
const assert = require('node:assert/strict');
const loader = require('./load-ts.cjs');
const id = '111111111111111111111111';
const q1 = '222222222222222222222222';
const q2 = '333333333333333333333333';
const uid = '444444444444444444444444';
const query = value => ({ session() { return this; }, lean() { return this; }, then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); } });
function fixture(overrides = {}) {
    const attempts = [];
    const session = { _id: id, user_id: uid, type: 'SPRINT', question_ids: [q1, q2], attempt_ids: [], question_status: [], current_index: 0, total_time_ms: 0,
        status: 'IN_PROGRESS', started_at: new Date(Date.now() - 1000), config: { time_limit_ms: 60000 }, async save() {}, ...overrides };
    let serial = Promise.resolve();
    const mocks = {
        mongoose: { connection: { transaction(fn) { const result = serial.then(() => fn({})); serial = result.catch(() => {}); return result; } } },
        '@/core/db/connect': async () => {},
        '@/core/models/Session': { findOne(filter) { return query(filter._id === id && filter.user_id === uid ? session : null); } },
        '@/core/models/Question': { findById(questionId) { return query([q1, q2].includes(questionId) ? { _id: questionId, options: [{ id: 'A' }, { id: 'B' }], correct_option: 'B', subject: 'QUANT', pattern: 'Algebra', difficulty: 'EASY' } : null); } },
        '@/core/models/Attempt': {
            findOne(filter) { return query(attempts.find(a => a.session_id === filter.session_id && a.question_id === filter.question_id && a.user_id === filter.user_id)); },
            find(filter) { return query(attempts.filter(a => a.session_id === filter.session_id && a.user_id === filter.user_id)); },
            async create(rows) { const created = rows.map(row => ({ ...row, _id: String(attempts.length + 1) })); attempts.push(...created); return created; },
        },
        '@/core/models/User': {}, '@/core/models/DailyActivity': {},
    };
    return { ...loader(mocks)('src/lib/session-service.ts'), attempts, session };
}
test('another user cannot submit, complete, timeout or abandon a session', async () => {
    const f = fixture();
    await assert.rejects(f.recordSessionAttempt('other', id, q1, 'B'), { status: 404 });
    for (const action of ['complete','timeout','abandon']) await assert.rejects(f.finishSession('other', id, action), { status: 404 });
    assert.equal(f.attempts.length, 0); assert.equal(f.session.status, 'IN_PROGRESS');
});
test('rejects invalid ids, foreign questions, out-of-order questions and invalid options', async () => {
    const f = fixture();
    await assert.rejects(f.recordSessionAttempt(uid, 'bad-id', q1, 'A'), { status: 400 });
    await assert.rejects(f.recordSessionAttempt(uid, id, uid, 'A'), { status: 400 });
    await assert.rejects(f.recordSessionAttempt(uid, id, q2, 'A'), { status: 409 });
    await assert.rejects(f.recordSessionAttempt(uid, id, q1, 'FORGED'), { status: 400 });
    assert.equal(f.attempts.length, 0);
});
test('scores on the server and records measured elapsed time', async () => {
    const f = fixture();
    const result = await f.recordSessionAttempt(uid, id, q1, 'B');
    assert.equal(result.is_correct, true); assert.equal(f.session.current_index, 1);
    assert.ok(f.attempts[0].time_ms >= 1000); assert.equal(f.session.question_status[0].status, 'CORRECT');
});
test('concurrent duplicate submissions count once and are retryable', async () => {
    const f = fixture();
    const results = await Promise.all(Array.from({ length: 8 }, () => f.recordSessionAttempt(uid, id, q1, 'B')));
    assert.equal(f.attempts.length, 1); assert.equal(f.session.correct_count, 1);
    assert.ok(results.every(r => r.attempt_id === results[0].attempt_id));
    await assert.rejects(f.recordSessionAttempt(uid, id, q1, 'A'), { status: 409 });
});
test('rejects expired and inactive session submissions', async () => {
    await assert.rejects(fixture({ started_at: new Date(Date.now() - 60001) }).recordSessionAttempt(uid, id, q1, 'B'), { status: 410 });
    await assert.rejects(fixture({ status: 'COMPLETED' }).recordSessionAttempt(uid, id, q1, 'B'), { status: 409 });
});
test('does not allow early timeout or completion', async () => {
    const f = fixture();
    await assert.rejects(f.finishSession(uid, id, 'timeout'), { status: 409 });
    await assert.rejects(f.finishSession(uid, id, 'complete'), { status: 409 });
});
test('finish persists correct summary once and preserves it on repeated finish calls', async () => {
    const f = fixture();
    await f.recordSessionAttempt(uid, id, q1, 'B');
    await f.recordSessionAttempt(uid, id, q2, 'SKIPPED');
    await f.finishSession(uid, id, 'complete');
    assert.equal(f.session.stats.correct, 1); assert.equal(f.session.stats.skipped, 1);
    assert.equal(f.session.stats.attempted, 1); assert.equal(f.session.stats.accuracy, 50);
    assert.equal(f.session.stats.not_attempted, 0); assert.equal(f.session.status, 'COMPLETED');
    await f.finishSession(uid, id, 'abandon'); assert.equal(f.session.status, 'COMPLETED');
});
test('expired sessions retain unanswered questions in timeout results', async () => {
    const f = fixture({ started_at: new Date(Date.now() - 60001) });
    await f.finishSession(uid, id, 'timeout');
    assert.equal(f.session.expired, true); assert.equal(f.session.stats.not_attempted, 2);
    assert.equal(f.session.stats.accuracy, 0); assert.equal(f.session.stats.total_time_ms, 0);
});
test('untimed quick practice does not expire', () => {
    const { sessionExpired } = loader()('src/lib/session-rules.ts');
    assert.equal(sessionExpired({ started_at: new Date(0), config: { time_limit_ms: 0 } }), false);
});
