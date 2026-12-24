'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MathText } from '@/components/ui/MathText';
import Header from '@/components/layout/Header';
import { practiceFetch } from '@/lib/practice-browser';
import { getTopicName } from '@/lib/topicMapping';
import { formatTime } from '@/utils/format';

type Attempt = {
    id: string;
    slug: string | null;
    number: number | null;
    questionTitle: string;
    subject: string;
    pattern: string;
    isCorrect: boolean;
    optionSelected: string;
    assisted: boolean;
    retry: boolean;
    timeMs: number;
    createdAt: string;
};
type History = { data: Attempt[]; pagination: { total: number; page: number; totalPages: number } };
const control = 'min-h-10 rounded-lg border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50';

export default function SubmissionsPage() {
    const [history, setHistory] = useState<History>();
    const [page, setPage] = useState(1);
    const [subject, setSubject] = useState('');
    const [difficulty, setDifficulty] = useState('');
    const [pattern, setPattern] = useState('');
    const [status, setStatus] = useState('');
    const [topics, setTopics] = useState<string[]>([]);
    const [loaded, setLoaded] = useState('');
    const [error, setError] = useState('');
    const [reload, setReload] = useState(0);
    const query = new URLSearchParams({ offset: String((page - 1) * 20), subject, difficulty, pattern, status }).toString();

    useEffect(() => {
        const controller = new AbortController();
        practiceFetch<{ data: { patterns: string[] } }>('/api/attempts/filters', { signal: controller.signal })
            .then(response => setTopics(response.data.patterns)).catch(() => {});
        return () => controller.abort();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        practiceFetch<History>('/api/attempts/history?' + query, { signal: controller.signal })
            .then(response => { setHistory(response); setLoaded(query); setError(''); })
            .catch(error => { if (!controller.signal.aborted) { setError(error.message); setLoaded(query); } });
        return () => controller.abort();
    }, [query, reload]);

    const pending = loaded !== query;
    return <><Header activePage="submissions" /><main className="mx-auto max-w-6xl px-4 py-8 sm:px-7">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-3xl font-bold tracking-tight">Attempt history</h1>
            <Link href="/bookmarks?view=mistakes" className={control}>Review mistakes</Link>
        </header>
        <section aria-label="Attempt filters" className="mb-4 flex flex-wrap gap-2">
            <select aria-label="Subject" value={subject} className={control} onChange={event => { setSubject(event.target.value); setPage(1); }}>
                <option value="">All subjects</option><option value="QUANT">Quant</option><option value="REASONING">Reasoning</option>
            </select>
            <select aria-label="Topic" value={pattern} className={control} onChange={event => { setPattern(event.target.value); setPage(1); }}>
                <option value="">All topics</option>{topics.map(topic => <option key={topic} value={topic}>{getTopicName(topic)}</option>)}
            </select>
            <select aria-label="Difficulty" value={difficulty} className={control} onChange={event => { setDifficulty(event.target.value); setPage(1); }}>
                <option value="">All difficulties</option><option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option>
            </select>
            <select aria-label="Result" value={status} className={control} onChange={event => { setStatus(event.target.value); setPage(1); }}>
                <option value="">All results</option><option value="correct">Correct</option><option value="wrong">Incorrect</option><option value="skipped">Skipped</option>
            </select>
        </section>
        <section aria-label="Attempts" aria-busy={pending} className="rounded-xl border border-border bg-card p-4">
            {pending ? <p className="text-sm text-muted-foreground">Loading attempts…</p>
                : error ? <p role="alert" className="text-sm text-rose-400">{error} <button type="button" onClick={() => setReload(value => value + 1)} className="underline">Retry</button></p>
                : !history?.data.length ? <p className="text-sm text-muted-foreground">No attempts to show. <Link href="/problems" className="text-amber-400 hover:underline">Practice questions</Link></p>
                : <ol className="divide-y divide-border">
                    {history.data.map(attempt => {
                        const status = attempt.optionSelected === 'SKIPPED' ? 'Skipped' : attempt.isCorrect ? 'Correct' : 'Incorrect';
                        const title = <MathText>{attempt.questionTitle.replaceAll('[IMAGE]', ' [Diagram] ')}</MathText>;
                        return <li key={attempt.id} className="grid gap-x-4 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_10rem_6rem] sm:items-center">
                            <div className="min-w-0">
                                <p className="mb-1 text-xs text-muted-foreground">{attempt.number && <span className="font-semibold text-amber-400">#{attempt.number} · </span>}{getTopicName(attempt.pattern)}</p>
                                {attempt.slug ? <Link href={'/problems/' + attempt.slug + '?section=' + attempt.subject} className="line-clamp-2 text-sm hover:text-amber-400">{title}</Link>
                                    : <p className="line-clamp-2 text-sm">{title}</p>}
                            </div>
                            <p className="text-sm"><span className={status === 'Correct' ? 'text-emerald-400' : status === 'Incorrect' ? 'text-rose-400' : 'text-muted-foreground'}>{status}</span>
                                {attempt.assisted && <span className="ml-2 text-xs text-muted-foreground">Assisted</span>}
                                {attempt.retry && <span className="ml-2 text-xs text-muted-foreground">Retry</span>}
                            </p>
                            <div className="text-xs text-muted-foreground">
                                <time dateTime={attempt.createdAt}>{new Date(attempt.createdAt).toLocaleDateString()}</time>
                                {attempt.timeMs > 0 && <span className="ml-2 sm:ml-0 sm:block">{formatTime(attempt.timeMs)}</span>}
                            </div>
                        </li>;
                    })}
                </ol>}
        </section>
        {!pending && !error && history && history.pagination.totalPages > 1 && <nav aria-label="Attempt pages" className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <button className={control} disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button>
            <span>Page {page} of {history.pagination.totalPages} · {history.pagination.total} attempts</span>
            <button className={control} disabled={page >= history.pagination.totalPages} onClick={() => setPage(value => value + 1)}>Next</button>
        </nav>}
    </main></>;
}
