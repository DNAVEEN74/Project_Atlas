const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
const mongoose = require('mongoose');
const load = require('./load-ts.cjs')();

test('practice and sprint transactions against an isolated replica set', async t => {
    delete process.env.MONGODB_URI;
    process.env.JWT_SECRET = randomUUID();
    const replica = await MongoMemoryReplSet.create({
        binary: { downloadDir: path.resolve(__dirname, '../node_modules/.cache/mongodb') },
        instanceOpts: [{ launchTimeout: 90000 }],
        replSet: { count: 1, ip: '127.0.0.1' },
    });
    t.after(async () => {
        try { await mongoose.disconnect(); } finally { await replica.stop(); }
    });
    process.env.MONGODB_URI = replica.getUri('prepleague_test');
    assert.match(process.env.MONGODB_URI, /^mongodb:\/\/127\.0\.0\.1:/);
    await load('src/core/db/connect.ts').default();
    const models = ['User', 'Question', 'Attempt', 'Session', 'DailyActivity'].map(name =>
        load('src/core/models/' + name + '.ts').default);
    await Promise.all(models.map(model => model.init()));
    const [User, Question, Attempt, Session, Daily] = models;
    const user = await User.create({ email: 'test@example.invalid', profile: { name: 'Test', username: 'test' }, password_hash: 'fixture' });
    const questions = await Question.create([1, 2, 3].map(n => ({
        text: 'Select ' + n, subject: 'QUANT', pattern: 'numbers', difficulty: 'EASY',
        options: ['A','B','C','D'].map((id,i) => ({ id, text: String(i+1) })),
        correct_option: ['A','B','C'][n-1], question_number: n, is_live: true, needs_review: n === 3,
        source: { exam: 'SSC CGL', year: 2024, shift: 'fixture' },
    })));
    const [first, second, pending] = questions;
    const { savePracticeAnswer } = load('src/lib/practice-service.ts');
    const { updateSprintProgress, finishSession } = load('src/lib/session-service.ts');
    await t.test('unreviewed questions stay inaccessible and guest answers leave no history', async () => {
        await assert.rejects(savePracticeAnswer({ questionId: pending.id, optionSelected: 'C' }), /not found/i);
        const result = await savePracticeAnswer({ questionId: first.id, optionSelected: 'B' });
        assert.equal(result.is_correct, false);
        assert.equal(result.correct_option, undefined);
        assert.equal(await Attempt.countDocuments(), 0);
    });
    await t.test('identical retries produce one attempt and repeated practice counts once toward goals', async () => {
        const input = { questionId: first.id, optionSelected: 'A', requestId: randomUUID() };
        const [a,b] = await Promise.all([savePracticeAnswer(input, user.id), savePracticeAnswer(input, user.id)]);
        assert.equal(a.id, b.id);
        assert.equal(await Attempt.countDocuments(), 1);
        const retry = await savePracticeAnswer({ ...input, requestId: randomUUID() }, user.id);
        assert.equal(retry.is_retry, true);
        assert.equal((await Daily.findOne({user_id:user.id})).questions_solved, 1);
    });
    await t.test('navigation and revision are ungraded until an idempotent finish', async () => {
        const sprint = await Session.create({ user_id: user.id, type: 'SPRINT',
            config: { subject: 'QUANT', difficulty: 'EASY', question_count: 2, time_limit_ms: 120000, penalty: 0.5 },
            question_ids: [first.id, second.id], started_at: new Date() });
        const update = (q, selected) => updateSprintProgress(user.id, sprint.id, q.id, { selected, navigate: true });
        const saved = await update(second, 'A');
        assert.equal(saved.is_correct, undefined);
        await update(first, 'B');
        await update(second, 'B');
        assert.equal(await Attempt.countDocuments({session_id:sprint.id}), 0);
        await Promise.all([1,2].map(() => finishSession(user.id, sprint.id, 'complete')));
        const final = await Session.findById(sprint.id);
        assert.equal(final.status, 'COMPLETED');
        assert.equal(final.stats.correct, 1);
        assert.equal(final.stats.incorrect, 1);
        assert.equal(await Attempt.countDocuments({session_id:sprint.id}), 2);
    });
    const services = require('./load-ts.cjs')({
        '@/lib/auth': {
            getCurrentUser: async () => ({ userId: user.id }),
            requireAdmin: async () => ({ user: { userId: user.id }, error: null }),
        },
        './r2': { deleteUserAvatars: async () => {} },
    });
    const post = body => new Request('http://localhost/', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    await t.test('preview is read-only and repeated synthetic imports create one unpublished draft', async () => {
        const { POST } = services('src/app/api/admin/questions/import/route.ts');
        const questions = [{ ...first.toObject(), text: 'Synthetic draft', is_live: true, needs_review: false }];
        const preview = await POST(post(questions));
        assert.equal((await preview.json()).eligible, 1);
        assert.equal(await Question.countDocuments(), 3);
        for (const expected of [1, 0]) {
            const result = await POST(post({ mode: 'import', questions }));
            assert.equal((await result.json()).created, expected);
        }
        const draft = await Question.findOne({text:'Synthetic draft'});
        assert.equal(draft.is_live, false);
        assert.equal(draft.needs_review, true);
        assert.equal(draft.question_number, 4);
    });
    await t.test('legacy preview is opt-in, development-only and preserves catalog search scope', async () => {
        const scenarios = {
            reviewed: { needs_review: false, archived_at: null, import_key: 'fixture-reviewed' },
            legacy: {},
            imageReview: { needs_image_review: true },
            archived: { needs_review: false, archived_at: new Date() },
            archivedLegacy: { archived_at: new Date() },
            imported: { import_key: 'fixture-imported' },
            draft: { is_live: false },
            otherExam: { source: { exam: 'Other exam', year: 2024, shift: 'fixture' } },
        };
        const fixtures = await Question.create(Object.entries(scenarios).map(([name, fields]) => ({
            text: 'Visibility fixture ' + name,
            subject: 'QUANT', pattern: 'numbers', difficulty: 'EASY',
            options: [{ id: 'A', text: 'Fixture option' }], correct_option: 'A',
            source: { exam: 'SSC CGL', year: 2024, shift: 'fixture' },
            is_live: true, needs_review: true, needs_image_review: false,
            ...fields,
        })));

        const savedEnvironment = {
            NODE_ENV: process.env.NODE_ENV,
            PREPLEAGUE_PREVIEW_LEGACY_LIVE: process.env.PREPLEAGUE_PREVIEW_LEGACY_LIVE,
        };
        const setEnvironment = (key, value) => {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        };
        const reviewSession = await Session.create({
            user_id: user.id, type: 'SPRINT', status: 'COMPLETED',
            config: { subject: 'QUANT', difficulty: 'EASY', question_count: fixtures.length, time_limit_ms: 120000, penalty: 0.5 },
            question_ids: fixtures.map(row => row.id), started_at: new Date(),
        });
        try {
            for (const [environment, flag, preview] of [
                ['development', undefined, false],
                ['development', 'false', false],
                ['production', 'true', false],
                ['test', 'true', false],
                ['development', 'true', true],
            ]) {
                setEnvironment('NODE_ENV', environment);
                setEnvironment('PREPLEAGUE_PREVIEW_LEGACY_LIVE', flag);
                const fresh = require('./load-ts.cjs')({
                    '@/lib/auth': {
                        getCurrentUser: async () => ({ userId: user.id }),
                        requireContentReviewer: async () => ({ user: { userId: user.id }, error: null }),
                    },
                });
                const { catalogFilter, findPracticeQuestion } = fresh('src/lib/practice-catalog.ts');
                const { sprintPool } = fresh('src/lib/sprint-pool.ts');
                const expected = (preview ? [fixtures[0].id, fixtures[1].id] : [fixtures[0].id]).sort();
                const filter = await catalogFilter(new URLSearchParams('query=Visibility%20fixture'));
                const catalog = await Question.find(filter).select('_id');
                assert.deepEqual(catalog.map(row => row.id).sort(), expected);
                const sprint = await Question.find({ ...sprintPool('QUANT'), text: /^Visibility fixture/ }).select('_id');
                assert.deepEqual(sprint.map(row => row.id).sort(), expected);
                assert.equal(Boolean(await findPracticeQuestion(fixtures[1].id)), preview);

                if (environment === 'production' || preview) {
                    const { GET: reviewSprint } = fresh('src/app/api/sprint/[id]/review/route.ts');
                    const response = await reviewSprint(new Request('http://localhost/'), { params: Promise.resolve({ id: reviewSession.id }) });
                    assert.equal(response.status, 200);
                    const { review } = await response.json();
                    assert.deepEqual(review.questions.filter(row => row.solution_token).map(row => row.question_id).sort(), expected);
                }
                if (preview) {
                    const { GET: listQuestions } = fresh('src/app/api/admin/questions/route.ts');
                    const { GET: adminStats } = fresh('src/app/api/admin/stats/route.ts');
                    const response = await listQuestions({ nextUrl: new URL('http://localhost/?state=published') });
                    assert.equal(response.status, 200);
                    const { questions } = await response.json();
                    assert.deepEqual(questions.map(row => row._id).sort(), [first.id, second.id, fixtures[0].id].sort());
                    assert.equal((await (await adminStats()).json()).verified, 3);
                }
            }
        } finally {
            for (const [key, value] of Object.entries(savedEnvironment)) setEnvironment(key, value);
            await Session.deleteOne({ _id: reviewSession._id });
            await Question.deleteMany({ _id: { $in: fixtures.map(row => row._id) } });
        }
    });
    await t.test('bookmark filters retain source labels and exclude other difficulties before pagination', async () => {
        const { GET, POST } = services('src/app/api/study/route.ts');
        const list = async difficulty => {
            const response = await GET({ nextUrl: new URL('http://localhost/api/study?difficulty=' + difficulty) });
            assert.equal(response.status, 200);
            return response.json();
        };
        const toggle = add => POST(post({ action: 'bookmark', questionId: first.id, add }));
        assert.equal((await toggle(true)).status, 200);
        const easy = await list('EASY');
        assert.equal(easy.total, 1);
        assert.deepEqual(easy.data[0].source, { exam: 'SSC CGL', year: 2024 });
        assert.equal((await list('HARD')).total, 0);
        assert.equal((await toggle(false)).status, 200);
        assert.equal((await list('EASY')).total, 0);
    });
    await t.test('notes, export and transactional deletion stay scoped to the current account', async () => {
        const { POST } = services('src/app/api/study/route.ts');
        const { accountExport, deleteAccount } = services('src/lib/account.ts');
        const Study = services('src/core/models/StudyQuestion.ts').default;
        const other = new mongoose.Types.ObjectId();
        await Study.create({ user_id: other, question_id: first.id, note: 'Private' });
        const response = await POST(post({action:'note', questionId:first.id, note:'Revisit this'}));
        assert.equal(response.status, 200);
        const data = await accountExport(user.id);
        assert.equal(data.profile.password_hash, undefined);
        assert.deepEqual(data.study.map(entry => entry.note), ['Revisit this']);
        await deleteAccount(user);
        for (const model of [Study, Attempt, Session, Daily]) {
            assert.equal(await model.countDocuments({user_id:user.id}), 0);
        }
        assert.equal(await User.findById(user.id), null);
        assert.equal(await Study.countDocuments({user_id:other}), 1);
    });
});
