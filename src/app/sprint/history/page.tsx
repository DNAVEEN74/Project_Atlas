'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { TrophyIcon } from 'lucide-react';
import { ChevronLeftIcon, ChevronRightIcon, BoltIcon } from '@/components/icons';
import SummaryCards from '@/components/sprint/SummaryCards';
import Header from '@/components/layout/Header';
import { useAuth } from '@/contexts/AuthContext';
import { getTopicName } from '@/lib/topicMapping';

type HistoryData = {
    stats: { totalSprints: number; completedCount: number; avgAccuracy: number; avgTimePerQuestion: number };
    pagination: { current: number; pages: number; total: number; limit: number };
    sessions: {
        id: string; createdAt: string; subject: string; topics: string[]; difficulty: string; difficulties?: string[]; years?: number[];
        score: number; totalQuestions: number; attempted: number; accuracy: number; timeTaken: number; completed: boolean; expired: boolean;
    }[];
};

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

    const sessions = data?.sessions ?? [];
    const stats = data?.stats;
    const pagination = data?.pagination;
    const isLoading = loading || Boolean(user && !data && !error);

    const formatDate = (date: string) => new Date(date).toLocaleDateString(undefined, {
        month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
    const formatTime = (ms: number) => {
        const seconds = Math.floor(ms / 1000);
        return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    };
    const selectFilter = (next: string) => {
        if (filter === next) return;
        setError('');
        setData(undefined);
        setFilter(next);
        setPage(1);
    };

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white selection:bg-violet-500/30">
            <Header activePage="sprint" />

            <main className="container mx-auto max-w-7xl px-4 py-8 space-y-6">
                <div className="mb-8 flex flex-col md:flex-row md:items-center md:justify-between">
                    <div>
                        <Link href="/dashboard" className="inline-flex items-center gap-2 text-[#CAC4D0] hover:text-[#E6E1E5] transition-colors mb-4 rounded-full px-3 py-1.5 hover:bg-[#1f1f1f] -ml-3">
                            <ChevronLeftIcon sx={{ fontSize: '1.25rem' }} />
                            <span className="font-medium text-sm tracking-wide">Back to Dashboard</span>
                        </Link>
                        <h1 className="text-4xl md:text-5xl font-medium tracking-tight text-[#E6E1E5] flex items-center gap-4">
                            <BoltIcon className="text-amber-500 w-10 h-10" />
                            Sprint History
                        </h1>
                    </div>

                    <Link
                        href="/sprint"
                        className="w-fit bg-[#E8DEF8] text-[#1D192B] px-6 py-3 rounded-full font-medium text-sm hover:bg-[#E8DEF8]/90 transition-colors flex items-center gap-2 shadow-sm mt-4 md:mt-0"
                    >
                        <BoltIcon sx={{ fontSize: '1.1rem' }} />
                        New Sprint
                    </Link>
                </div>

                {/* Filters */}
                {user && <div className="rounded-full border border-[#1f1f1f] bg-[#141414] p-2 flex items-center w-fit max-w-full">
                    <div className="flex items-center overflow-x-auto">
                        <button
                            type="button" aria-pressed={filter === 'ALL'} onClick={() => selectFilter('ALL')}
                            className={`px-5 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${filter === 'ALL'
                                ? 'bg-[#36343B] text-[#E6E1E5]'
                                : 'text-[#CAC4D0] hover:text-[#E6E1E5] hover:bg-[#1f1f1f]'
                                }`}
                        >
                            All Sprints
                        </button>
                        <button
                            type="button" aria-pressed={filter === 'QUANT'} onClick={() => selectFilter('QUANT')}
                            className={`px-5 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${filter === 'QUANT'
                                ? 'bg-[#594100] text-[#FFB951]'
                                : 'text-[#CAC4D0] hover:text-[#E6E1E5] hover:bg-[#1f1f1f]'
                                }`}
                        >
                            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                            Quant
                        </button>
                        <button
                            type="button" aria-pressed={filter === 'REASONING'} onClick={() => selectFilter('REASONING')}
                            className={`px-5 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${filter === 'REASONING'
                                ? 'bg-[#332D41] text-[#D0BCFF]'
                                : 'text-[#CAC4D0] hover:text-[#E6E1E5] hover:bg-[#1f1f1f]'
                                }`}
                        >
                            <span className="w-2 h-2 rounded-full bg-violet-500"></span>
                            Reasoning
                        </button>
                    </div>
                </div>}

                {!loading && !user && <p className="rounded-[24px] border border-[#1f1f1f] bg-[#141414] p-6"><Link href="/login?redirect=%2Fsprint%2Fhistory" className="text-[#D0BCFF] underline">Sign in</Link> to see your sprint results.</p>}
                {error && <p role="alert" className="text-sm text-[#FFB4AB]">{error} <button type="button" className="underline" onClick={() => { setError(''); setReload(current => current + 1); }}>Retry</button></p>}
                {isLoading && sessions.length === 0 ? (
                    <div className="rounded-[24px] border border-[#1f1f1f] bg-[#141414] flex flex-col items-center justify-center py-20 text-neutral-500 animate-pulse">
                        <div className="w-8 h-8 rounded-full border-2 border-neutral-600 border-t-white animate-spin mb-4"></div>
                        <p role="status">Loading history…</p>
                    </div>
                ) : data && !sessions.length ? (
                    <div className="rounded-[24px] border border-[#1f1f1f] bg-[#141414] p-16 text-center">
                        <TrophyIcon size={48} className="text-neutral-800 mb-2 mx-auto" />
                        <p className="text-neutral-500">{filter === 'ALL' ? 'No sprint history found.' : 'No saved sprints for this subject.'}</p>
                        <Link href="/sprint" className="text-amber-500 hover:text-amber-400 text-sm font-medium mt-2 inline-block">
                            Start your first Sprint
                        </Link>
                    </div>
                ) : stats && pagination ? (
                    <>
                        {/* Summary Cards */}
                        <SummaryCards
                            totalSprints={stats.totalSprints}
                            avgAccuracy={stats.avgAccuracy}
                            completedCount={stats.completedCount}
                            avgTimePerQuestion={stats.avgTimePerQuestion}
                        />

                        {/* Pagination Table */}
                        {sessions.length > 0 && (
                            <section className="overflow-hidden rounded-[24px] border border-[#1f1f1f] bg-[#141414]">
                                <div className="flex items-center justify-between px-6 py-5 border-b border-[#1f1f1f]">
                                    <h2 className="text-lg font-medium text-[#E6E1E5]">Sprint Sessions</h2>
                                    <span className="text-sm font-medium text-[#CAC4D0]">{pagination.total} total</span>
                                </div>

                                <div className="overflow-x-auto">
                                    <div className="min-w-[900px]">
                                        <div className="grid grid-cols-12 gap-4 px-6 py-4 text-xs font-semibold text-[#938F99] uppercase tracking-wider border-b border-[#1f1f1f]">
                                            <div className="col-span-3">Date</div>
                                            <div className="col-span-2">Subject</div>
                                            <div className="col-span-2">Topics</div>
                                            <div className="col-span-1">Diff</div>
                                            <div className="col-span-1 text-center">Score</div>
                                            <div className="col-span-1 text-center">Acc</div>
                                            <div className="col-span-1 text-center">Time</div>
                                            <div className="col-span-1 text-right">Action</div>
                                        </div>

                                        {sessions.map(sub => {
                                            const topics = [...new Set(sub.topics.filter(topic => topic.toUpperCase() !== 'ALL').map(getTopicName))].join(', ') || 'All Topics';
                                            const difficulty = (sub.difficulties?.length ? sub.difficulties : [sub.difficulty]).filter(Boolean).map(level => level.toLowerCase()).join(', ') || 'medium';
                                            return <div key={sub.id} className="grid grid-cols-12 gap-4 px-6 py-5 items-center hover:bg-[#1f1f1f]/50 transition-colors border-b border-[#1f1f1f] last:border-0">
                                                <div className="col-span-3">
                                                    <p className="text-sm md:text-base font-medium text-[#E6E1E5]">{formatDate(sub.createdAt)}</p>
                                                    {(sub.expired || !sub.completed || Boolean(sub.years?.length)) && <p className="mt-1 text-xs text-[#CAC4D0]">{[sub.expired ? 'Time expired' : !sub.completed ? 'Ended early' : '', sub.years?.join(', ')].filter(Boolean).join(' · ')}</p>}
                                                </div>
                                                <div className="col-span-2">
                                                    <span className={`px-3 py-1.5 text-xs font-medium rounded-full ${sub.subject === 'QUANT'
                                                        ? 'bg-[#594100] text-[#FFB951]'
                                                        : 'bg-[#332D41] text-[#D0BCFF]'}`}>
                                                        {sub.subject.charAt(0) + sub.subject.slice(1).toLowerCase()}
                                                    </span>
                                                </div>
                                                <div className="col-span-2 text-sm text-[#CAC4D0] truncate" title={topics}>
                                                    {topics}
                                                </div>
                                                <div className="col-span-1">
                                                    <span className={`inline-block max-w-full truncate align-middle text-xs font-medium capitalize px-3 py-1.5 rounded-full ${sub.difficulty === 'HARD' ? 'bg-[#4B191D] text-[#FFB4AB]' :
                                                        sub.difficulty === 'MEDIUM' ? 'bg-[#594100] text-[#FFB951]' :
                                                            'bg-[#143224] text-[#6DD58C]'
                                                        }`} title={difficulty}>
                                                        {difficulty}
                                                    </span>
                                                </div>
                                                <div className="col-span-1 text-center">
                                                    <span className="text-base font-bold text-[#E6E1E5]">{sub.score}</span>
                                                    <span className="text-sm font-medium text-[#CAC4D0]">/{sub.totalQuestions}</span>
                                                </div>
                                                <div className="col-span-1 text-center">
                                                    <span className={`text-base font-bold ${sub.accuracy >= 80 ? 'text-[#6DD58C]' : sub.accuracy >= 50 ? 'text-[#FFB951]' : 'text-[#FFB4AB]'}`}>
                                                        {sub.attempted > 0 ? `${sub.accuracy}%` : '—'}
                                                    </span>
                                                </div>
                                                <div className="col-span-1 text-center text-sm font-medium text-[#CAC4D0] font-mono">
                                                    {formatTime(sub.timeTaken)}
                                                </div>
                                                <div className="col-span-1 flex justify-end">
                                                    <Link
                                                        href={`/sprint/${sub.id}/summary`}
                                                        className="px-4 py-2 text-xs font-bold text-[#E6E1E5] hover:text-white bg-[#36343B] hover:bg-[#4A4458] rounded-full transition-all"
                                                    >
                                                        Results
                                                    </Link>
                                                </div>
                                            </div>
                                        })}
                                    </div>
                                </div>

                                {pagination.pages > 1 && (
                                    <div className="px-6 py-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-[#1f1f1f]">
                                        <p className="text-sm font-medium text-[#CAC4D0]">
                                            Showing <span className="font-medium text-[#E6E1E5]">{(pagination.current - 1) * pagination.limit + 1}</span> to <span className="font-medium text-[#E6E1E5]">{Math.min(pagination.current * pagination.limit, pagination.total)}</span> of <span className="font-medium text-[#E6E1E5]">{pagination.total}</span> results
                                        </p>
                                        <div className="flex gap-2 bg-[#0a0a0a] p-1 rounded-full border border-[#1f1f1f]">
                                            <button
                                                type="button" aria-label="Previous page" onClick={() => setPage(page - 1)}
                                                disabled={page <= 1}
                                                className="p-2 rounded-full text-[#CAC4D0] hover:text-[#E6E1E5] hover:bg-[#1f1f1f] disabled:opacity-30 disabled:hover:bg-transparent transition-all"
                                            >
                                                <ChevronLeftIcon sx={{ fontSize: '1.25rem' }} />
                                            </button>
                                            <div className="flex items-center gap-1 px-3">
                                                <span className="text-sm font-medium text-[#E6E1E5]">Page {pagination.current} of {pagination.pages}</span>
                                            </div>
                                            <button
                                                type="button" aria-label="Next page" onClick={() => setPage(page + 1)}
                                                disabled={page >= pagination.pages}
                                                className="p-2 rounded-full text-[#CAC4D0] hover:text-[#E6E1E5] hover:bg-[#1f1f1f] disabled:opacity-30 disabled:hover:bg-transparent transition-all"
                                            >
                                                <ChevronRightIcon sx={{ fontSize: '1.25rem' }} />
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </section>
                        )}
                    </>
                ) : null}
            </main>
        </div>
    );
}
