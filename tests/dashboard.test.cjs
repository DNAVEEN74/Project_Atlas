const assert = require('node:assert/strict');
const test = require('node:test');
const load = require('./load-ts.cjs')();

const { activityStreak, bestActivityStreak, dashboardTopicName, normalizeSection, topicMetrics, weakTopics, weeklyTrends } = load('src/lib/dashboard-metrics.ts');

function day(date, quant, reasoning) {
    return { date, quant_solved: quant, reasoning_solved: reasoning, questions_solved: quant + reasoning };
}

function metrics(total, correct, timed = 0, time_ms = 0) {
    return { total, correct, timed, time_ms };
}

test('subject streaks continue from yesterday and break across a missed day', () => {
    const days = [day('2026-12-20', 2, 1), day('2026-12-22', 1, 1), day('2026-12-23', 1, 0), day('2026-12-24', 0, 1)];
    assert.equal(activityStreak(days, '2026-12-24', 'ALL'), 3);
    assert.equal(activityStreak(days, '2026-12-24', 'QUANT'), 2);
    assert.equal(activityStreak(days, '2026-12-24', 'REASONING'), 1);
    assert.equal(activityStreak(days, '2026-12-26', 'ALL'), 0);
    assert.equal(bestActivityStreak(days, 'ALL'), 3);
    assert.equal(bestActivityStreak(days, 'QUANT'), 2);
    assert.equal(bestActivityStreak(days, 'REASONING'), 1);
});

test('recommendations use independent first attempts and require available questions', () => {
    const history = [
        { _id: { pattern: 'PERCENTAGE', subject: 'QUANT', kind: 'first' }, ...metrics(4, 1) },
        { _id: { pattern: 'PERCENTAGE', subject: 'QUANT', kind: 'retry' }, ...metrics(4, 4) },
        { _id: { pattern: 'PERCENTAGE', subject: 'QUANT', kind: 'assisted' }, ...metrics(3, 3) },
        { _id: { pattern: 'SERIES', subject: 'REASONING', kind: 'first' }, ...metrics(5, 0) },
        { _id: { pattern: 'RATIO', subject: 'QUANT', kind: 'first' }, ...metrics(2, 0) },
    ];
    const catalog = ['PERCENTAGE', 'RATIO'].map(pattern => ({ _id: { subject: 'QUANT', pattern }, count: 3 }));
    const topics = topicMetrics(catalog, history);
    const recommended = weakTopics(topics);
    assert.equal(recommended.length, 1);
    assert.deepEqual(recommended[0].attempts, { first: metrics(4, 1), retry: metrics(4, 4), assisted: metrics(3, 3) });
    assert.deepEqual(weakTopics(topics, 'REASONING'), []);
    assert.equal(normalizeSection('unexpected'), 'ALL');
});

test('weekly trends weight accuracy by attempts and pace by timed attempts', () => {
    const trend = [
        { _id: { day: '2026-12-17', subject: 'QUANT' }, ...metrics(3, 2, 1, 5000) },
        { _id: { day: '2026-12-18', subject: 'QUANT' }, ...metrics(2, 1, 2, 6000) },
        { _id: { day: '2026-12-24', subject: 'REASONING' }, ...metrics(3, 3, 0, 0) },
    ];
    const days = [day('2026-12-17', 3, 0), day('2026-12-18', 2, 0), day('2026-12-24', 0, 3)];
    assert.deepEqual(weeklyTrends(trend, days, '2026-12-24', 'ALL').slice(-2), [
        { start: '2026-12-11', end: '2026-12-17', accuracy: 67, avgTimeMs: 5000, attempts: 3, activeDays: 1 },
        { start: '2026-12-18', end: '2026-12-24', accuracy: 80, avgTimeMs: 3000, attempts: 5, activeDays: 2 },
    ]);
    assert.deepEqual(weeklyTrends(trend, days, '2026-12-24', 'REASONING').at(-1), {
        start: '2026-12-18', end: '2026-12-24', accuracy: 100, avgTimeMs: null, attempts: 3, activeDays: 1,
    });
});

test('image questions have topic labels without depending on question text', () => {
    assert.equal(dashboardTopicName('counting_figures', ''), 'Counting Figures');
    assert.equal(dashboardTopicName(' ', '  Figure-based reasoning  '), 'Figure-based reasoning');
    const [uncategorized] = topicMetrics([{ _id: { pattern: null, subject: 'REASONING' }, count: 2 }], []);
    assert.equal(uncategorized.display_name, 'Uncategorized questions');
    assert.equal(uncategorized.pattern, '');
    assert.equal(uncategorized.available, 2);
});
