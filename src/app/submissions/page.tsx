'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MathText } from '@/components/ui/MathText';
import { CustomSelect } from '@/components/ui/CustomSelect';
import { CancelIcon, CheckCircleOutlinedIcon, ChevronLeftIcon, ChevronRightIcon, DocumentIcon } from '@/components/icons';
import Header from '@/components/layout/Header';
import { useAuth } from '@/contexts/AuthContext';
import { practiceFetch } from '@/lib/practice-browser';
import { getTopicName } from '@/lib/topicMapping';
import { formatDate, formatTime } from '@/utils/format';

type Attempt = {
    id: string;
    slug: string | null;
    number: number | null;
    questionTitle: string;
    subject: string;
    difficulty?: string;
    pattern: string;
    isCorrect: boolean;
    optionSelected: string;
    assisted: boolean;
    retry: boolean;
    timeMs: number;
    createdAt: string;
};
type History = { data: Attempt[]; pagination: { total: number; page: number; totalPages: number } };
const pageSize = 20;

export default function SubmissionsPage() {
    const { user, loading } = useAuth();
    return <SubmissionHistory key={user?.id} userId={user?.id} loading={loading} />;
}

function SubmissionHistory({ userId, loading }: { userId?: string; loading: boolean }) {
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
    const query = new URLSearchParams({ offset: String((page - 1) * pageSize), subject, difficulty, pattern, status }).toString();

    useEffect(() => {
        if (!userId) return;
        const controller = new AbortController();
        practiceFetch<{ data: { patterns: string[] } }>('/api/attempts/filters', { signal: controller.signal })
            .then(response => setTopics(response.data.patterns)).catch(() => {});
        return () => controller.abort();
    }, [userId]);

    useEffect(() => {
        if (!userId) return;
        const controller = new AbortController();
        practiceFetch<History>('/api/attempts/history?' + query, { signal: controller.signal })
            .then(response => { setHistory(response); setLoaded(query + ':' + reload); setError(''); })
            .catch(error => { if (!controller.signal.aborted) { setError(error.message); setLoaded(query + ':' + reload); } });
        return () => controller.abort();
    }, [query, reload, userId]);

    const pending = loading || Boolean(userId && loaded !== query + ':' + reload);
    const pagination = history?.pagination;
    const chip = 'inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium';
    const metadata = 'rounded-full border border-[#2b2b2b] bg-[#0a0a0a] px-3 py-1';
    const step = 'rounded-full p-2 text-[#CAC4D0] transition-colors hover:bg-[#1f1f1f] hover:text-indigo-400 disabled:opacity-40';
    const filters = [
        { value: subject, setValue: setSubject, options: [{ value: '', label: 'All Subjects' }, { value: 'QUANT', label: 'Quant' }, { value: 'REASONING', label: 'Reasoning' }] },
        { value: pattern, setValue: setPattern, options: [{ value: '', label: 'All Topics' }, ...topics.map(value => ({ value, label: getTopicName(value) }))] },
        { value: status, setValue: setStatus, options: [{ value: '', label: 'All Results' }, { value: 'correct', label: 'Correct Only' }, { value: 'wrong', label: 'Incorrect Only' }, { value: 'skipped', label: 'Skipped Only' }] },
        { value: difficulty, setValue: setDifficulty, options: [{ value: '', label: 'All Difficulties' }, { value: 'EASY', label: 'Easy' }, { value: 'MEDIUM', label: 'Medium' }, { value: 'HARD', label: 'Hard' }] },
    ];

    return <div className="min-h-screen bg-[#0a0a0a]">
        <Header activePage="submissions" />
        <main className="w-full px-6 py-8 lg:px-12">
            <div className="mx-auto max-w-6xl">
                <header className="mb-10">
                    <Link href="/dashboard" className="-ml-3 mb-4 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[#CAC4D0] transition-colors hover:bg-[#1f1f1f] hover:text-[#E6E1E5]">
                        <ChevronLeftIcon sx={{ fontSize: '1.25rem' }} />
                        <span className="text-sm font-medium tracking-wide">Back to Dashboard</span>
                    </Link>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <h1 className="flex items-center gap-4 text-4xl font-medium tracking-tight text-[#E6E1E5] md:text-5xl"><DocumentIcon className="h-10 w-10 shrink-0 text-indigo-400" />All Submissions</h1>
                        <Link href="/bookmarks?view=mistakes" className="rounded-full border border-[#1f1f1f] bg-[#141414] px-4 py-2 text-sm font-medium text-[#CAC4D0] hover:bg-[#1f1f1f] hover:text-white">Review mistakes</Link>
                    </div>
                </header>
                {userId && <section aria-label="Attempt filters" className="mb-6 flex flex-wrap gap-4">
                    {filters.map(({ value, options, setValue }) => <CustomSelect key={options[0].label} value={value} options={options} className="min-w-36 max-w-full" onChange={next => { setValue(next); setPage(1); }} />)}
                </section>}
                <section aria-label="Attempts" aria-busy={pending}>
                    {pending ? <div role="status" className="p-16 text-center"><span className="sr-only">Loading attempts…</span><div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent" /></div>
                        : !userId ? <p><Link href="/login?redirect=%2Fsubmissions" className="text-indigo-300 underline">Sign in</Link> to see your attempt history.</p>
                        : error ? <p role="alert" className="rounded-[24px] bg-[#141414] p-6 text-sm text-rose-400">{error} <button type="button" onClick={() => setReload(value => value + 1)} className="underline">Retry</button></p>
                        : !history?.data.length ? <div className="rounded-[24px] bg-[#141414] px-8 py-20 text-center">
                            <DocumentIcon className="mx-auto mb-4 h-16 w-16 text-[#938F99] opacity-50" />
                            <h2 className="mb-2 text-xl font-medium text-[#E6E1E5]">No submissions found</h2>
                            <p className="text-[#CAC4D0]">Questions you solve will appear here.</p>
                            <Link href="/problems" className="mt-3 inline-block text-sm text-indigo-400 hover:underline">Practice questions</Link>
                        </div>
                        : <ol className="space-y-4">
                            {history.data.map(attempt => {
                                const skipped = attempt.optionSelected === 'SKIPPED';
                                const result = skipped ? 'Skipped' : attempt.isCorrect ? 'Correct' : 'Incorrect';
                                const resultColor = skipped ? 'bg-[#2b2b2b] text-[#CAC4D0]' : attempt.isCorrect ? 'bg-[#143224] text-[#6DD58C]' : 'bg-[#4B191D] text-[#FFB4AB]';
                                const difficultyColor = attempt.difficulty === 'EASY' ? 'bg-[#143224] text-[#6DD58C]' : attempt.difficulty === 'MEDIUM' ? 'bg-[#594100] text-[#FFB951]' : 'bg-[#4B191D] text-[#FFB4AB]';
                                const title = <MathText>{attempt.questionTitle.replaceAll('[IMAGE]', ' [Diagram] ')}</MathText>;
                                const content = <>
                                    <div className="mb-4 flex flex-wrap items-center gap-2">
                                        <span className={chip + ' ' + resultColor}>
                                            {skipped ? null : attempt.isCorrect ? <CheckCircleOutlinedIcon sx={{ fontSize: '1rem' }} /> : <CancelIcon sx={{ fontSize: '1rem' }} />}
                                            {result}
                                        </span>
                                        {attempt.difficulty && <span className={chip + ' capitalize ' + difficultyColor}>{attempt.difficulty.toLowerCase()}</span>}
                                        {attempt.subject && <span className={chip + ' bg-[#2b2b2b] capitalize text-[#CAC4D0]'}>{attempt.subject.toLowerCase()}</span>}
                                        {attempt.assisted && <span className={chip + ' bg-[#2b2b2b] text-[#CAC4D0]'}>Assisted</span>}
                                        {attempt.retry && <span className={chip + ' bg-[#2b2b2b] text-[#CAC4D0]'}>Retry</span>}
                                    </div>
                                    <p className="mb-4 line-clamp-2 text-[18px] font-medium leading-relaxed text-[#E6E1E5] transition-colors group-hover:text-indigo-400">
                                        {attempt.number && <span className="mr-2 text-sm text-[#938F99]">#{attempt.number}</span>}{title}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium text-[#938F99]">
                                        <span className={metadata}>{getTopicName(attempt.pattern) || 'General'}</span>
                                        <time className={metadata} dateTime={attempt.createdAt}>{formatDate(attempt.createdAt)}</time>
                                        {attempt.timeMs > 0 && <span className={metadata + ' font-mono'}>{formatTime(attempt.timeMs)}</span>}
                                    </div>
                                </>;
                                return <li key={attempt.id} className="rounded-[24px] bg-[#141414] transition-colors hover:bg-[#1f1f1f]">
                                    {attempt.slug ? <Link href={'/problems/' + attempt.slug + '?section=' + attempt.subject} className="group block rounded-[24px] p-6">{content}</Link> : <div className="p-6">{content}</div>}
                                </li>;
                            })}
                        </ol>}
                </section>
                {userId && !pending && !error && pagination && pagination.totalPages > 1 && <nav aria-label="Attempt pages" className="mt-8 flex flex-col items-center justify-between gap-4 px-2 sm:flex-row">
                    <p className="text-sm font-medium text-[#CAC4D0]">Showing <span className="text-[#E6E1E5]">{(page - 1) * pageSize + 1}</span> to <span className="text-[#E6E1E5]">{Math.min(page * pageSize, pagination.total)}</span> of <span className="text-[#E6E1E5]">{pagination.total}</span> submissions</p>
                    <div className="flex max-w-full flex-wrap items-center justify-center gap-1 rounded-full bg-[#141414] p-1">
                        <button type="button" aria-label="Previous page" className={step} disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeftIcon sx={{ fontSize: '1.5rem' }} /></button>
                        {pageNumbers(page, pagination.totalPages).map((target, index) => target === '…'
                            ? <span key={index} className="px-1 text-sm text-neutral-500">…</span>
                            : <button key={index} type="button" aria-current={page === target ? 'page' : undefined} onClick={() => setPage(target)}
                                className={'grid h-8 w-8 place-items-center rounded-full text-sm font-bold sm:h-9 sm:w-9 ' + (page !== target ? 'text-neutral-400 hover:bg-[#1f1f1f] hover:text-white' : subject === 'REASONING' ? 'bg-indigo-500 text-white' : 'bg-amber-500 text-black')}>{target}</button>)}
                        <button type="button" aria-label="Next page" className={step} disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}><ChevronRightIcon sx={{ fontSize: '1.5rem' }} /></button>
                    </div>
                </nav>}
            </div>
        </main>
    </div>;
}

function pageNumbers(page: number, total: number): (number | '…')[] {
    if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
    if (page <= 3) return [1, 2, 3, 4, '…', total];
    if (page >= total - 2) return [1, '…', total - 3, total - 2, total - 1, total];
    return [1, '…', page - 1, page, page + 1, '…', total];
}
