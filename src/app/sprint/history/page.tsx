'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, History } from 'lucide-react';
import Header from '@/components/layout/Header';
import { useAuth } from '@/contexts/AuthContext';
import { getTopicName } from '@/lib/topicMapping';

type HistoryData = {
    stats: { totalSprints: number; completedCount: number; avgAccuracy: number; avgTimePerQuestion: number };
    pagination: { current: number; pages: number };
    sessions: {
        id: string; createdAt: string; subject: string; topics: string[]; difficulty: string; difficulties?: string[]; years?: number[];
        score: number; totalQuestions: number; attempted: number; accuracy: number; timeTaken: number; completed: boolean; expired: boolean;
    }[];
};
const panel = 'rounded-2xl border border-white/10 bg-[#141414] p-4 sm:p-6';
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-3 text-sm font-semibold hover:bg-white/10 disabled:opacity-40';
const filters = [{ label: 'All subjects', value: 'ALL' }, { label: 'Quant', value: 'QUANT' }, { label: 'Reasoning', value: 'REASONING' }];

export default function SprintHistoryPage() {
    const { user, loading } = useAuth();
    const [data, setData] = useState<HistoryData>();
    const [filter, setFilter] = useState('ALL');
    const [page, setPage] = useState(1);
    const [error, setError] = useState('');
    const [reload, setReload] = useState(0);

    useEffect(() => {
        if (!user) return;
        const request = new AbortController();
        fetch(`/api/sprint/history?filter=${filter}&page=${page}`, { signal: request.signal })
            .then(async response => {
                const body = await response.json();
                if (!response.ok) throw new Error(body.error || 'Could not load sprint history.');
                setData(body);
                setError('');
            })
            .catch(reason => { if (!request.signal.aborted) setError(reason.message); });
        return () => request.abort();
    }, [user, filter, page, reload]);

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200">
            <Header activePage="sprint" />
            <main className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6">
                <Link href="/sprint" className="inline-flex min-h-9 items-center gap-2 text-sm text-neutral-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Sprint setup</Link>
                <h1 className="flex items-center gap-2 text-2xl font-bold text-white"><History className="h-6 w-6 text-amber-400" /> Sprint History</h1>
                {!loading && !user && <p className={panel}><Link href="/login?redirect=%2Fsprint%2Fhistory" className="text-violet-300 underline">Sign in</Link> to see your sprint results.</p>}
                {user && <>
                    <div className="flex flex-wrap gap-2">
                        {filters.map(item => <button type="button" key={item.value} aria-pressed={filter === item.value}
                            className={`${button} ${filter === item.value ? 'bg-violet-600 hover:bg-violet-500' : ''}`}
                            onClick={() => {
                                if (filter === item.value) return;
                                setData(undefined);
                                setFilter(item.value);
                                setPage(1);
                            }}>{item.label}</button>)}
                    </div>
                    {error && <p role="alert" className="text-sm text-red-300">{error} <button type="button" className="underline" onClick={() => setReload(current => current + 1)}>Retry</button></p>}
                    {!data && !error && <p role="status">Loading sprint history…</p>}
                    {data && <section className={panel}>
                        <div className="mb-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                            <p><span className="block text-neutral-400">Saved sprints</span><strong className="text-lg text-white">{data.stats.totalSprints}</strong></p>
                            <p><span className="block text-neutral-400">Completed</span><strong className="text-lg text-white">{data.stats.completedCount}</strong></p>
                            <p><span className="block text-neutral-400">Mean accuracy</span><strong className="text-lg text-white">{data.stats.totalSprints ? `${data.stats.avgAccuracy}%` : '—'}</strong></p>
                            <p><span className="block text-neutral-400">Avg time per question</span><strong className="text-lg text-white">{data.stats.totalSprints ? `${data.stats.avgTimePerQuestion}s` : '—'}</strong></p>
                        </div>
                        {!data.sessions.length && <p className="border-t border-white/10 pt-4 text-sm text-neutral-400">No saved sprints for this subject.</p>}
                        {data.sessions.map(session => {
                            const seconds = Math.floor(session.timeTaken / 1000);
                            const color = session.accuracy <= 30 ? 'text-red-300' : session.accuracy <= 60 ? 'text-amber-300' : session.accuracy <= 80 ? 'text-lime-300' : 'text-emerald-300';
                            const topics = [...new Set(session.topics.filter(topic => topic.toUpperCase() !== 'ALL').map(getTopicName))].join(', ');
                            return (
                                <article key={session.id} className="grid gap-3 border-t border-white/10 py-4 sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-6">
                                    <div className="min-w-0">
                                        <h2 className="break-words font-semibold text-white">{session.subject === 'QUANT' ? 'Quant' : 'Reasoning'} · {topics || 'All topics'}</h2>
                                        <p className="mt-1 text-xs text-neutral-400">
                                            {new Date(session.createdAt).toLocaleDateString()} · {session.difficulties?.length ? session.difficulties.map(level => level.toLowerCase()).join(', ') : session.difficulty.toLowerCase()}
                                            {session.years?.length ? ` · ${session.years.join(', ')}` : ''}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-3 text-sm tabular-nums">
                                        <span>{session.score}/{session.totalQuestions} correct</span>
                                        {session.attempted > 0 && <span className={color}>{session.accuracy}%</span>}
                                        <span className="text-neutral-400">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
                                        {session.expired && <span className="text-amber-300">Time expired</span>}
                                        {!session.completed && <span className="text-neutral-400">Ended early</span>}
                                    </div>
                                    <Link className={`${button} justify-self-start`} href={`/sprint/${session.id}/summary`}>Results</Link>
                                </article>
                            );
                        })}
                        {data.pagination.pages > 1 && <nav className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4" aria-label="History pages">
                            <button type="button" className={button} disabled={page <= 1} onClick={() => setPage(current => current - 1)}>Previous</button>
                            <span className="text-sm text-neutral-400">Page {data.pagination.current} of {data.pagination.pages}</span>
                            <button type="button" className={button} disabled={page >= data.pagination.pages} onClick={() => setPage(current => current + 1)}>Next</button>
                        </nav>}
                    </section>}
                </>}
            </main>
        </div>
    );
}
