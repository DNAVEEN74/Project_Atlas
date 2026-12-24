'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, Bookmark, CircleCheck, CircleX, ListFilter, Search } from 'lucide-react';
import { MathText } from '@/components/ui/MathText';
import { useAuth } from '@/contexts/AuthContext';
import { parsePracticeFilters, type PracticeListItem } from '@/lib/practice';
import { guestProgress, practiceFetch } from '@/lib/practice-browser';
import { getTopicName } from '@/lib/topicMapping';

type Facets = { data: { code: string; subject: string; count: number; name: string }[]; years: number[] };
type Catalog = { data: PracticeListItem[]; pagination: { page: number; totalPages: number; total: number; limit: number } };
const fieldClass = 'min-h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-amber-500';

function CatalogContent() {
    const params = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const { user, loading: authLoading } = useAuth();
    const filters = parsePracticeFilters(params);
    const subject = filters.subject || 'QUANT';
    const [facets, setFacets] = useState<Facets>();
    const [catalog, setCatalog] = useState<Catalog>();
    const [filterError, setFilterError] = useState(false);
    const [error, setError] = useState('');
    const [refresh, setRefresh] = useState(0);
    const [loading, setLoading] = useState(true);
    const query = new URLSearchParams(params);
    query.set('section', subject);
    const queryKey = query.toString();

    useEffect(() => {
        const controller = new AbortController();
        practiceFetch<Facets>('/api/questions/patterns', { signal: controller.signal })
            .then(setFacets).catch(() => { if (!controller.signal.aborted) setFilterError(true); });
        return () => controller.abort();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        let active = true;
        practiceFetch<Catalog>('/api/questions?' + queryKey, { signal: controller.signal })
            .then(data => { if (active) { setCatalog(data); setError(''); } })
            .catch(error => { if (active) setError(error.message); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; controller.abort(); };
    }, [queryKey, user?.id, refresh]);

    function change(key: string, values: string[]) {
        setLoading(true);
        if (key !== 'page') query.delete('page');
        if (key === 'section') query.delete('pattern');
        query.delete(key);
        values.filter(Boolean).forEach(value => query.append(key, value));
        if (query.toString() === queryKey && params.toString() === queryKey) {
            setLoading(false);
            return;
        }
        router.push(pathname + '?' + query.toString(), { scroll: key === 'page' });
    }

    const pagination = catalog?.pagination;
    const linkParams = new URLSearchParams(query);
    linkParams.delete('page');
    linkParams.delete('limit');
    const topics = facets?.data.filter(topic => topic.subject === subject) || [];

    return (
        <main className="mx-auto max-w-6xl px-4 py-7 sm:px-7 sm:py-10">
            <header className="mb-6">
                <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">SSC CGL practice</h1>
                <p className="mt-2 text-sm text-muted-foreground">Previous year questions in English</p>
            </header>

            <div className="sticky top-16 z-30 -mx-4 border-b border-border bg-background px-4 py-2 sm:static sm:mx-0 sm:border-0 sm:px-0">
                <nav aria-label="Subject" className="flex gap-2">
                    {[['QUANT', 'Quant'], ['REASONING', 'Reasoning']].map(([value, label]) => (
                        <button key={value} type="button" onClick={() => change('section', [value])} aria-pressed={subject === value}
                            className={'min-h-10 rounded-lg border px-5 text-sm font-semibold ' + (subject === value ? 'border-amber-500/50 bg-amber-500/15 text-amber-400' : 'border-border text-muted-foreground hover:text-foreground')}>
                            {label}
                        </button>
                    ))}
                </nav>
            </div>

            <section aria-label="Question filters" className="my-4 flex flex-wrap items-start gap-2">
                <details className="relative">
                    <summary className={fieldClass + ' flex cursor-pointer list-none items-center gap-2'}><ListFilter size={16} /> {filters.topics.length ? 'Topics (' + filters.topics.length + ')' : 'Topics'}</summary>
                    <div className="absolute left-0 z-20 mt-2 max-h-[55vh] w-64 overflow-y-auto rounded-lg border border-border bg-popover p-2 shadow-xl">
                        {filters.topics.length > 0 && <button type="button" onClick={() => change('pattern', [])} className="mb-1 px-2 py-2 text-sm text-amber-400">Clear topics</button>}
                        {topics.map(topic => (
                            <label key={topic.code} className="flex cursor-pointer items-center gap-2 rounded px-2 py-2 text-sm hover:bg-muted">
                                <input type="checkbox" className="accent-amber-500" checked={filters.topics.includes(topic.code)}
                                    onChange={event => change('pattern', event.target.checked ? [...filters.topics, topic.code] : filters.topics.filter(code => code !== topic.code))} />
                                <span className="flex-1">{topic.name}</span><span className="text-muted-foreground">{topic.count}</span>
                            </label>
                        ))}
                        {!topics.length && <p className="p-2 text-sm text-muted-foreground">{filterError ? 'Topics could not load' : facets ? 'No topics available' : 'Loading topics…'}</p>}
                    </div>
                </details>
                <select aria-label="Difficulty" className={fieldClass} value={filters.difficulty || ''} onChange={event => change('difficulty', [event.target.value])}>
                    <option value="">All difficulties</option><option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option>
                </select>
                <select aria-label="Exam year" className={fieldClass} value={filters.year || ''} onChange={event => change('year', [event.target.value])}>
                    <option value="">All years</option>
                    {[...new Set([...(filters.year ? [filters.year] : []), ...(facets?.years || [])])].sort((a, b) => b - a).map(year => <option key={year} value={year}>{year}</option>)}
                </select>
                {user && !authLoading && <select aria-label="Practice status" className={fieldClass} value={filters.status || ''} onChange={event => change('filter', [event.target.value])}>
                    <option value="">All statuses</option><option value="unattempted">Unattempted</option><option value="correct">Solved</option><option value="wrong">Incorrect</option><option value="bookmarked">Bookmarked</option>
                </select>}
                <form className="flex min-w-0 flex-1 gap-1 sm:max-w-xs sm:ml-auto" onSubmit={event => {
                    event.preventDefault();
                    const search = new FormData(event.currentTarget).get('search');
                    change('query', [typeof search === 'string' ? search.trim() : '']);
                }}>
                    <input key={filters.search} name="search" aria-label="Search questions" defaultValue={filters.search} className={fieldClass + ' w-full min-w-28'} placeholder="Keyword or question #" maxLength={120} />
                    <button className={fieldClass} aria-label="Search"><Search size={16} /></button>
                </form>
            </section>

            <div aria-live="polite" aria-busy={loading}>
                {error ? <div role="alert" className="rounded-xl border border-border p-6 text-sm">{error} <button className="ml-2 text-amber-400 underline" onClick={() => { setLoading(true); setRefresh(value => value + 1); }}>Retry</button></div>
                    : loading ? <p className="rounded-xl border border-border p-6 text-sm text-muted-foreground">Loading questions…</p>
                    : !catalog?.data.length ? <p className="rounded-xl border border-border p-6 text-sm text-muted-foreground">No questions match these filters.</p>
                    : <ol className="space-y-2 sm:space-y-0 sm:divide-y sm:divide-border sm:overflow-hidden sm:rounded-xl sm:border sm:border-border">
                        {catalog.data.map(item => {
                            const guest = user ? null : guestProgress(item.id);
                            const status = guest === 'skipped' ? 'skipped' : guest ? guest.is_correct ? 'correct' : 'wrong' : item.status;
                            return <li key={item.id}>
                                <Link href={'/problems/' + item.slug + '?' + linkParams.toString()} className="group grid min-h-20 grid-cols-[1fr_auto] gap-x-3 gap-y-2 rounded-lg border border-border bg-card px-4 py-3 hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 sm:grid-cols-[4rem_minmax(0,1fr)_8rem_6rem_4rem_2.5rem] sm:items-center sm:rounded-none sm:border-0">
                                    <span className="text-xs font-semibold tabular-nums text-amber-400">{item.questionNumber ? '#' + item.questionNumber : 'Question'}</span>
                                    <span className="order-last col-span-2 line-clamp-2 min-w-0 text-sm font-medium sm:order-none sm:col-span-1"><MathText>{item.title.replaceAll('[IMAGE]', ' [Diagram] ').trim() || 'Diagram question'}</MathText></span>
                                    <span className="hidden truncate text-xs text-muted-foreground sm:block" title={item.topic || getTopicName(item.pattern)}>{item.topic || getTopicName(item.pattern)}</span>
                                    <span className="hidden text-xs capitalize text-muted-foreground sm:block">{item.difficulty.toLowerCase()}</span>
                                    <span className="hidden text-xs tabular-nums text-muted-foreground sm:block">{item.year}</span>
                                    <span className="flex items-center gap-1 text-muted-foreground">
                                        {item.bookmarked && <Bookmark size={14} aria-label="Bookmarked" />}
                                        {status === 'correct' ? <CircleCheck size={16} className="text-emerald-400" aria-label="Solved" />
                                            : status === 'wrong' ? <CircleX size={16} className="text-rose-400" aria-label="Incorrect" />
                                            : status === 'skipped' ? <span aria-label="Skipped">–</span> : <span className="h-2 w-2 rounded-full border border-muted-foreground" aria-label="Unattempted" />}
                                    </span>
                                    <span className="order-last col-span-2 truncate text-xs text-muted-foreground sm:hidden">{item.topic || getTopicName(item.pattern)} · <span className="capitalize">{item.difficulty.toLowerCase()}</span> · {item.year}</span>
                                </Link>
                            </li>;
                        })}
                    </ol>}
            </div>

            {!error && !loading && pagination && pagination.total > 0 && (
                <nav aria-label="Question pages" className="mt-5 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <button type="button" disabled={pagination.page <= 1} onClick={() => change('page', [String(pagination.page - 1)])} className={fieldClass + ' flex items-center gap-2 disabled:opacity-40'}><ArrowLeft size={15} /> Previous</button>
                    <span className="text-center text-xs text-muted-foreground">Page {pagination.page} of {pagination.totalPages} · {pagination.total.toLocaleString()} questions</span>
                    <button type="button" disabled={pagination.page >= pagination.totalPages} onClick={() => change('page', [String(pagination.page + 1)])} className={fieldClass + ' flex items-center gap-2 disabled:opacity-40'}>Next <ArrowRight size={15} /></button>
                </nav>
            )}
        </main>
    );
}

export default function ProblemsPage() {
    return <Suspense fallback={<main className="mx-auto max-w-6xl p-6">Loading practice…</main>}><CatalogContent /></Suspense>;
}
