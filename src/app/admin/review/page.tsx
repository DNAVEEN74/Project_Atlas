'use client';

import Image from 'next/image';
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
    archived_at?: string;
    is_live: boolean;
    needs_review?: boolean;
    needs_image_review?: boolean;
};
type Queue = { questions: Question[]; pagination: { total: number; totalPages: number; page: number } };
const input = 'w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-neutral-100';
const button = 'rounded-lg border border-neutral-700 px-3 py-2 text-sm hover:border-amber-500 disabled:opacity-40';
const primary = 'rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-black hover:bg-amber-400 disabled:opacity-40';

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

    return <main className="min-h-screen bg-[#0f0f0f] p-5 text-white sm:p-8">
        <div className="mx-auto max-w-5xl space-y-5">
            <h1 className="text-3xl font-bold">Question review</h1>
            <div className="flex flex-wrap gap-4">
                <label>Status <select className={input} value={filter} onChange={event => selectQueue(event.target.value)}>
                    <option value="draft">Draft</option><option value="published">Published</option>
                    <option value="archived">Archived</option><option value="all">All</option>
                </select></label>
                <label>Subject <select className={input} value={subject} onChange={event => selectQueue(filter, event.target.value)}>
                    <option value="">All subjects</option><option value="QUANT">Quant</option><option value="REASONING">Reasoning</option>
                </select></label>
            </div>
            {error && <p role="alert" className="text-rose-300">{error} <button className="underline" onClick={() => { setError(''); setReload(value => value + 1); }}>Refresh</button></p>}
            {notice && <p role="status" className="text-emerald-300">{notice}</p>}
            {!queue && !error && <p>Loading questions…</p>}
            {queue?.questions.length === 0 && <p>No questions match these filters.</p>}
            {queue?.questions.map(question => {
                const draft = editing?.id === question._id ? editing.content : null;
                const active = draft ?? question;
                const published = question.is_live && !question.needs_image_review && !question.needs_review;
                const disabled = busy === question._id;
                return <article key={question._id} className="space-y-4 rounded-2xl border border-neutral-800 bg-[#191919] p-5">
                    <div className="flex flex-wrap justify-between gap-2 text-sm text-neutral-300">
                        <span>{question.subject} · {question.pattern} · {question.difficulty}</span>
                        <span>{question.archived_at ? 'Archived' : published ? 'Published' : 'Draft'}</span>
                    </div>
                    <p className="break-words text-xs text-neutral-400">{question.source.exam} · {question.source.shift}
                        {question.source.file_name && ` · ${question.source.file_name}`}
                        {question.source.question_number && ` · Q${question.source.question_number}`}
                        {question.source.pages?.length ? ` · PDF page ${question.source.pages.join(', ')}` : ''}
                    </p>
                    {draft ? <label className="block">Prompt<textarea rows={4} className={input} value={draft.text} onChange={event => edit({ text: event.target.value })} /></label>
                        : <MathText className="block whitespace-pre-wrap">{question.text}</MathText>}
                    <Asset value={active.image} alt="Question prompt or diagram" />
                    {draft && <label className="block text-sm">Prompt image <input type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled} onChange={event => upload(event, question)} /></label>}
                    <ol className="grid gap-3 md:grid-cols-2">
                        {active.options.map(option => <li key={option.id} className={`rounded-lg border p-3 ${option.id === active.correct_option ? 'border-emerald-600 bg-emerald-950/30' : 'border-neutral-700'}`}>
                            <p className="mb-2 text-sm font-semibold">{option.id}{option.id === active.correct_option && ' · Correct answer'}</p>
                            {draft ? <input aria-label={`Option ${option.id}`} className={input} value={option.text}
                                onChange={event => edit({ options: draft.options.map(item => item.id === option.id ? { ...item, text: event.target.value } : item) })} />
                                : <MathText>{option.text}</MathText>}
                            <Asset value={option.image} alt={`Option ${option.id} image`} />
                            {draft && <label className="block text-sm">Option {option.id} image <input type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled} onChange={event => upload(event, question, option.id)} /></label>}
                        </li>)}
                    </ol>
                    {question.verification && <p className="text-sm text-neutral-400">PDF key {question.verification.marker} on page {question.verification.page}</p>}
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
                        <div className="flex gap-2">
                            <button className={primary} disabled={disabled} onClick={() => change(question, 'edit')}>Save draft</button>
                            <button className={button} disabled={disabled} onClick={() => setEditing(null)}>Cancel</button>
                        </div>
                    </> : <div className="flex flex-wrap gap-2">
                        {!question.archived_at && (admin || !question.is_live) && <button className={button} disabled={disabled}
                            onClick={() => { setEditing({ id: question._id, content: question }); setError(''); }}>Edit</button>}
                        {admin && !question.archived_at && !published && <button className={primary} disabled={disabled} onClick={() => change(question, 'approve')}>Approve and publish</button>}
                        {admin && !question.archived_at && <button className={button} disabled={disabled} onClick={() => change(question, 'archive')}>Archive</button>}
                        {admin && question.archived_at && <button className={button} disabled={disabled} onClick={() => change(question, 'restore')}>Restore to drafts</button>}
                    </div>}
                </article>;
            })}
            {queue && queue.pagination.total > 0 && <nav aria-label="Question pages" className="flex items-center gap-4">
                <button className={button} disabled={queue.pagination.page === 1} onClick={() => setPage(queue.pagination.page - 1)}>Previous</button>
                <span>Page {queue.pagination.page} of {queue.pagination.totalPages} · {queue.pagination.total} questions</span>
                <button className={button} disabled={queue.pagination.page === queue.pagination.totalPages} onClick={() => setPage(queue.pagination.page + 1)}>Next</button>
            </nav>}
        </div>
    </main>;
}
