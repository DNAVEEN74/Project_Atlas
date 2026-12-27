'use client';

import Image from 'next/image';
import { Archive, Check, Pencil, RotateCcw, Save, X } from 'lucide-react';
import { useEffect, useState, type ChangeEvent } from 'react';
import { MathText } from '@/components/ui/MathText';
import { useAuth } from '@/contexts/AuthContext';

type Content = {
    text: string;
    image?: string;
    options: { id: string; text: string; image?: string }[];
    correct_option: string;
    hint?: string;
    solution?: string;
    subject: string;
    topic?: string;
    subtopic?: string;
    pattern: string;
    difficulty: string;
};
type Question = Content & {
    _id: string;
    __v?: number;
    source: { exam: string; year: number; shift: string; file_name?: string; question_number?: number; pages?: number[] };
    verification?: { marker: string; page: number };
    question_number?: number;
    archived_at?: string;
    is_live: boolean;
    needs_review?: boolean;
    needs_image_review?: boolean;
};
type Queue = { questions: Question[]; pagination: { total: number; totalPages: number; page: number } };
type CollectionStats = { total: number; verified: number; unverified: number; needImages: number };
const input = 'w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500';
const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-gray-600 bg-gray-700 px-3 py-2 text-sm font-medium text-white transition hover:bg-gray-600 disabled:opacity-40';
const primary = 'inline-flex items-center justify-center gap-2 rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-green-700 disabled:opacity-40';
const queueFilters = [
    { value: 'draft', label: 'Draft' },
    { value: 'published', label: 'Published' },
    { value: 'archived', label: 'Archived' },
    { value: 'all', label: 'All' },
];

function Asset({ value, alt }: { value?: string; alt: string }) {
    if (!value || !/^(?:https:\/\/|\/api\/question-media\/|\/pyq\/)/i.test(value)) return null;
    return <Image src={value.replace(/^\/pyq\//, '/api/question-media/')} alt={alt} width={700} height={260}
        unoptimized className="my-2 max-h-72 w-auto max-w-full rounded-md bg-white object-contain" />;
}

async function responseJson(response: Response) {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Request failed');
    return data;
}

export default function ReviewPage() {
    const { user } = useAuth();
    const admin = user?.role === 'ADMIN';
    const [filter, setFilter] = useState('draft');
    const [subject, setSubject] = useState('');
    const [page, setPage] = useState(1);
    const [reload, setReload] = useState(0);
    const [useQuestionLink, setUseQuestionLink] = useState(true);
    const [stats, setStats] = useState<CollectionStats>();
    const [queue, setQueue] = useState<Queue | null>(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [editing, setEditing] = useState<{ id: string; content: Content } | null>(null);
    const [busy, setBusy] = useState('');

    useEffect(() => {
        const abort = new AbortController();
        const requested = useQuestionLink ? new URLSearchParams(window.location.search).get('question') : null;
        const params = new URLSearchParams({ state: requested ? 'all' : filter, page: String(page), subject });
        if (requested) params.set('question', requested);
        fetch(`/api/admin/questions?${params}`, { signal: abort.signal, cache: 'no-store' })
            .then(responseJson).then(setQueue)
            .catch(cause => { if (!abort.signal.aborted) setError(cause.message); });
        return () => abort.abort();
    }, [filter, page, reload, subject, useQuestionLink]);

    useEffect(() => {
        const abort = new AbortController();
        fetch('/api/admin/stats', { signal: abort.signal, cache: 'no-store' })
            .then(responseJson)
            .then(setStats)
            .catch(() => { if (!abort.signal.aborted) setStats(undefined); });
        return () => abort.abort();
    }, [reload]);

    function selectQueue(value: string, nextSubject = subject) {
        setEditing(null);
        setError('');
        setNotice('');
        setUseQuestionLink(false);
        setFilter(value);
        setSubject(nextSubject);
        setPage(1);
    }

    async function change(question: Question, action: 'edit' | 'approve' | 'archive' | 'restore') {
        setBusy(question._id);
        setError('');
        setNotice('');
        try {
            const payload = { action, version: question.__v ?? 0, ...(action === 'edit' ? { content: editing?.content } : {}) };
            await responseJson(await fetch(`/api/admin/questions/${question._id}`, {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
            }));
            setEditing(null);
            setNotice({ edit: 'Draft saved.', approve: 'Question published.', archive: 'Question archived.', restore: 'Question restored to drafts.' }[action]);
            setReload(value => value + 1);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Update failed');
        } finally {
            setBusy('');
        }
    }

    function edit(values: Partial<Content>) {
        setEditing(current => current ? { ...current, content: { ...current.content, ...values } } : null);
    }

    async function upload(event: ChangeEvent<HTMLInputElement>, question: Question, optionId?: string) {
        const file = event.target.files?.[0];
        if (!file) return;
        setBusy(question._id);
        setError('');
        try {
            const form = new FormData();
            form.set('file', file);
            form.set('questionId', question._id);
            form.set('type', optionId ? 'option' : 'question');
            if (optionId) form.set('optionId', optionId);
            const { url } = await responseJson(await fetch('/api/upload', { method: 'POST', body: form }));
            setEditing(current => {
                if (!current || current.id !== question._id) return current;
                const content = optionId ? {
                    options: current.content.options.map(option => option.id === optionId ? { ...option, image: url } : option),
                } : { image: url };
                return { ...current, content: { ...current.content, ...content } };
            });
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Upload failed');
        } finally {
            setBusy('');
        }
    }

    return <main className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-900 to-gray-800 text-white">
        <header className="sticky top-0 z-10 border-b border-gray-700 bg-gray-800/50 backdrop-blur-sm">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
                <div>
                    <h1 className="bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-2xl font-bold text-transparent">Question Review</h1>
                    <p className="mt-1 text-sm text-gray-400">Review, edit, and upload images for extracted questions</p>
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-300">Subject
                    <select className="rounded-lg border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white" value={subject} onChange={event => selectQueue(filter, event.target.value)}>
                        <option value="">All subjects</option><option value="QUANT">Quant</option><option value="REASONING">Reasoning</option>
                    </select>
                </label>
            </div>
        </header>

        <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
            <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="flex flex-col-reverse rounded-xl border border-gray-700 bg-gradient-to-br from-gray-800 to-gray-900 p-4">
                    <dt className="text-sm text-gray-400">Total in Collection</dt><dd className="text-3xl font-bold">{stats?.total ?? '—'}</dd>
                </div>
                <div className="flex flex-col-reverse rounded-xl border border-green-800/50 bg-gradient-to-br from-green-900/50 to-gray-900 p-4">
                    <dt className="text-sm text-gray-400">Published</dt><dd className="text-3xl font-bold text-green-400">{stats?.verified ?? '—'}</dd>
                </div>
                <div className="flex flex-col-reverse rounded-xl border border-yellow-800/50 bg-gradient-to-br from-yellow-900/50 to-gray-900 p-4">
                    <dt className="text-sm text-gray-400">Not Live</dt><dd className="text-3xl font-bold text-yellow-400">{stats?.unverified ?? '—'}</dd>
                </div>
                <div className="flex flex-col-reverse rounded-xl border border-orange-800/50 bg-gradient-to-br from-orange-900/50 to-gray-900 p-4">
                    <dt className="text-sm text-gray-400">Need Images</dt><dd className="text-3xl font-bold text-orange-400">{stats?.needImages ?? '—'}</dd>
                </div>
            </dl>

            <fieldset className="flex flex-wrap gap-2">
                <legend className="sr-only">Status</legend>
                {queueFilters.map(item => <button key={item.value} type="button" aria-pressed={filter === item.value}
                    onClick={() => selectQueue(item.value)}
                    className={`rounded-lg border px-4 py-2 font-medium transition ${filter === item.value ? 'border-blue-600 bg-blue-600 text-white shadow-lg shadow-blue-500/25' : 'border-gray-700 bg-gray-800 text-gray-400 hover:bg-gray-700'}`}>
                    {item.label}
                </button>)}
            </fieldset>
            {error && <p role="alert" className="text-rose-300">{error} <button className="underline" onClick={() => { setError(''); setReload(value => value + 1); }}>Refresh</button></p>}
            {notice && <p role="status" className="text-emerald-300">{notice}</p>}
            {!queue && !error && <p role="status" className="py-12 text-center text-gray-400"><span className="mx-auto mb-3 block h-8 w-8 animate-spin rounded-full border-b-2 border-blue-500" />Loading questions…</p>}
            {queue?.questions.length === 0 && <p className="rounded-xl border border-gray-700 bg-gray-800/50 py-12 text-center text-gray-400">No questions match these filters.</p>}
            {queue?.questions.map(question => {
                const draft = editing?.id === question._id ? editing.content : null;
                const active = draft ?? question;
                const published = question.is_live && !question.needs_image_review && !question.needs_review;
                const disabled = busy === question._id;
                const number = question.source.question_number ?? question.question_number;
                const status = question.archived_at ? 'Archived' : published ? 'Published' : 'Draft';
                const cardBorder = published ? 'border-green-500/30 hover:border-green-500/50' : question.needs_image_review ? 'border-orange-500/30 hover:border-orange-500/50' : 'border-gray-700 hover:border-gray-600';
                const difficultyColor = question.difficulty === 'EASY' ? 'bg-emerald-500/20 text-emerald-400' : question.difficulty === 'MEDIUM' ? 'bg-amber-500/20 text-amber-400' : 'bg-rose-500/20 text-rose-400';
                return <article key={question._id} className={`overflow-hidden rounded-2xl border bg-gray-800/80 transition hover:shadow-xl ${cardBorder}`}>
                    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-700 bg-gray-900/50 px-4 py-4 sm:px-6">
                        <div className="flex flex-wrap items-center gap-2">
                            {number && <span className="rounded-full bg-blue-600 px-3 py-1 text-sm font-bold text-white">Q.{number}</span>}
                            <span className={`rounded px-2 py-1 text-xs font-medium ${question.subject === 'REASONING' ? 'bg-purple-500/20 text-purple-400' : 'bg-cyan-500/20 text-cyan-400'}`}>{question.subject}</span>
                            <span className={`rounded px-2 py-1 text-xs font-medium ${difficultyColor}`}>{question.difficulty}</span>
                            {question.needs_image_review && <span className="rounded bg-orange-500/20 px-2 py-1 text-xs font-medium text-orange-400">Needs Image</span>}
                            <span className={`rounded px-2 py-1 text-xs font-medium ${published ? 'bg-green-500/20 text-green-400' : 'bg-gray-700 text-gray-200'}`}>{status}</span>
                        </div>
                        {draft ? <div className="flex flex-wrap gap-2">
                            <button className={primary} disabled={disabled} onClick={() => change(question, 'edit')}><Save className="h-4 w-4" /> Save draft</button>
                            <button className={button} disabled={disabled} onClick={() => setEditing(null)}><X className="h-4 w-4" /> Cancel</button>
                        </div> : <div className="flex flex-wrap gap-2">
                        {!question.archived_at && (admin || !question.is_live) && <button className={button} disabled={disabled}
                            onClick={() => { setEditing({ id: question._id, content: question }); setError(''); }}><Pencil className="h-4 w-4" /> Edit</button>}
                        {admin && !question.archived_at && !published && <button className={primary} disabled={disabled} onClick={() => change(question, 'approve')}><Check className="h-4 w-4" /> Approve and publish</button>}
                        {admin && !question.archived_at && <button className={button} disabled={disabled} onClick={() => change(question, 'archive')}><Archive className="h-4 w-4" /> Archive</button>}
                        {admin && question.archived_at && <button className={button} disabled={disabled} onClick={() => change(question, 'restore')}><RotateCcw className="h-4 w-4" /> Restore to drafts</button>}
                    </div>}
                    </header>
                    <div className="space-y-4 p-4 sm:p-6">
                    <p className="break-words text-xs text-gray-400">{question.source.exam} {question.source.year} · {question.source.shift} · {question.pattern}
                        {question.source.file_name && ` · ${question.source.file_name}`}
                        {question.source.pages?.length ? ` · PDF page ${question.source.pages.join(', ')}` : ''}
                    </p>
                    <div className={`grid gap-4 ${active.image || draft ? 'lg:grid-cols-3' : ''}`}>
                        <div className={active.image || draft ? 'lg:col-span-2' : undefined}>
                            {draft ? <label className="block text-sm text-gray-300">Prompt<textarea rows={4} className={input} value={draft.text} onChange={event => edit({ text: event.target.value })} /></label>
                                : <MathText className="block whitespace-pre-wrap leading-relaxed text-gray-200">{question.text}</MathText>}
                        </div>
                        {(active.image || draft) && <div>
                            <Asset value={active.image} alt="Question prompt or diagram" />
                            {draft && <label className="block text-sm text-gray-300">Prompt image <input className="mt-1 block max-w-full text-sm" type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled} onChange={event => upload(event, question)} /></label>}
                        </div>}
                    </div>
                    <ol className="grid gap-3 md:grid-cols-2">
                        {active.options.map(option => <li key={option.id} className={`rounded-xl border p-4 ${option.id === active.correct_option ? 'border-green-500/50 bg-gradient-to-br from-green-900/30 to-green-900/10' : 'border-gray-700 bg-gray-900/50'}`}>
                            <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><span className={`grid h-7 w-7 place-content-center rounded-md ${option.id === active.correct_option ? 'bg-green-600' : 'bg-gray-700'}`}>{option.id}</span>{option.id === active.correct_option && <span className="text-green-400">Correct answer</span>}</p>
                            {draft ? <input aria-label={`Option ${option.id}`} className={input} value={option.text}
                                onChange={event => edit({ options: draft.options.map(item => item.id === option.id ? { ...item, text: event.target.value } : item) })} />
                                : <MathText>{option.text}</MathText>}
                            <Asset value={option.image} alt={`Option ${option.id} image`} />
                            {draft && <label className="block text-sm">Option {option.id} image <input type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled} onChange={event => upload(event, question, option.id)} /></label>}
                        </li>)}
                    </ol>
                    {question.verification && <p className="text-sm text-gray-400">PDF key {question.verification.marker} on page {question.verification.page}</p>}
                    {!draft && question.hint && <div><h2 className="text-sm font-semibold">Hint</h2><MathText className="block whitespace-pre-wrap">{question.hint}</MathText></div>}
                    {!draft && question.solution && <div><h2 className="text-sm font-semibold">Solution</h2><MathText className="block whitespace-pre-wrap">{question.solution}</MathText></div>}
                    {draft ? <>
                        <div className="grid gap-3 md:grid-cols-3">
                            <label>Answer <select className={input} value={draft.correct_option} onChange={event => edit({ correct_option: event.target.value })}>
                                {draft.options.map(option => <option key={option.id}>{option.id}</option>)}
                            </select></label>
                            <label>Subject <select className={input} value={draft.subject} onChange={event => edit({ subject: event.target.value })}>
                                <option>QUANT</option><option>REASONING</option>
                            </select></label>
                            <label>Difficulty <select className={input} value={draft.difficulty} onChange={event => edit({ difficulty: event.target.value })}>
                                <option>EASY</option><option>MEDIUM</option><option>HARD</option>
                            </select></label>
                            <label>Topic <input className={input} value={draft.topic ?? ''} onChange={event => edit({ topic: event.target.value })} /></label>
                            <label>Subtopic <input className={input} value={draft.subtopic ?? ''} onChange={event => edit({ subtopic: event.target.value })} /></label>
                            <label>Pattern <input className={input} value={draft.pattern} onChange={event => edit({ pattern: event.target.value })} /></label>
                        </div>
                        <label className="block">Hint<textarea rows={2} className={input} value={draft.hint ?? ''} onChange={event => edit({ hint: event.target.value })} /></label>
                        <label className="block">Solution<textarea rows={3} className={input} value={draft.solution ?? ''} onChange={event => edit({ solution: event.target.value })} /></label>
                    </> : null}
                    </div>
                </article>;
            })}
            {queue && queue.pagination.total > 0 && <nav aria-label="Question pages" className="flex flex-wrap items-center gap-4 rounded-xl border border-gray-700 bg-gray-800/50 p-4 text-sm text-gray-300">
                <button className={button} disabled={queue.pagination.page === 1} onClick={() => setPage(queue.pagination.page - 1)}>Previous</button>
                <span>Page {queue.pagination.page} of {queue.pagination.totalPages} · {queue.pagination.total} questions</span>
                <button className={button} disabled={queue.pagination.page === queue.pagination.totalPages} onClick={() => setPage(queue.pagination.page + 1)}>Next</button>
            </nav>}
        </div>
    </main>;
}
