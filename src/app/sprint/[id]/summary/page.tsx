'use client';

import { trackProductEvent } from '@/lib/product-analytics';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { RotateCcw } from 'lucide-react';
import { ArrowBackIcon, EmojiEventsIcon, PlayArrowIcon, TargetIcon, TrendingUpIcon } from '@/components/icons';
import { CircularProgress } from '@/components/ui/CircularProgress';
import Header from '@/components/layout/Header';
import { type ISession } from '@/core/models/Session';
import { getTopicName } from '@/lib/topicMapping';

type Summary = {
    config: ISession['config'];
    stats: ISession['stats'];
    topic_performance: ISession['topic_performance'];
    type: ISession['type'];
    status: ISession['status'];
    expired: boolean;
    previous_accuracy?: number;
    score: { marks: number; max_marks: number; penalty: number };
    time_analysis: { target_time_per_question: number };
};

const button = 'w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white border border-neutral-700 hover:border-neutral-600 text-sm font-semibold transition-all disabled:opacity-40 disabled:hover:bg-neutral-800';

function pace(ms?: number) {
    if (ms === undefined) return '—';
    if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
    const seconds = Math.floor(ms / 1000);
    return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export default function SprintSummaryPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const router = useRouter();
    const [summary, setSummary] = useState<Summary>();
    const [error, setError] = useState('');
    const [retrying, setRetrying] = useState(false);

    useEffect(() => {
        const request = new AbortController();
        fetch(`/api/sprint/${id}/summary`, { signal: request.signal })
            .then(async response => {
                if (response.status === 409) {
                    router.replace(`/sprint/${id}`);
                    return;
                }
                if (response.status === 401) {
                    router.replace('/login');
                    return;
                }
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Could not load results.');
                setSummary(data.summary);
            })
            .catch(reason => { if (!request.signal.aborted) setError(reason.message); });
        return () => request.abort();
    }, [id, router]);

    async function retry(mode: 'all' | 'wrong' | 'skipped') {
        if (retrying) return;
        setRetrying(true);
        setError('');
        try {
            const response = await fetch(`/api/sprint/${id}/retry`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Could not start retry.');
            trackProductEvent('Sprint Started');
            router.push(`/sprint/${data.sessionId}`);
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Could not start retry.');
            setRetrying(false);
        }
    }


    const quick = summary?.type === 'QUICK_PRACTICE';
    const backHref = quick ? '/dashboard' : '/sprint/history';
    const stats = summary?.stats;
    if (!summary || !stats) return (
        <div className="min-h-screen bg-[#0f0f0f] text-neutral-200">
            <Header activePage="sprint" />
            <main className="grid place-content-center gap-4 px-6 py-20 text-center">
                {error ? <p role="alert" className="text-rose-400">{error}</p> : <p role="status" className="text-neutral-400"><span className="mx-auto mb-4 block h-12 w-12 animate-spin rounded-full border-4 border-amber-500/30 border-t-amber-500" />Loading results…</p>}
            </main>
        </div>
    );

    const isQuant = summary.config.subject === 'QUANT';
    const primaryColor = isQuant ? 'text-amber-500' : 'text-violet-500';
    const difficulty = (summary.config.difficulties?.length ? summary.config.difficulties : [summary.config.difficulty]).filter(Boolean).map(level => level.toLowerCase()).join(', ');
    const performance = stats.accuracy >= 80
        ? { label: 'Excellent', color: 'text-emerald-400' }
        : stats.accuracy >= 50
            ? { label: 'Good', color: 'text-amber-400' }
            : { label: 'Needs Practice', color: 'text-rose-400' };

    return (
        <div className="min-h-screen bg-[#0f0f0f] text-neutral-200 font-sans">
            <Header activePage="sprint" />

            <main className="max-w-7xl mx-auto px-6 lg:px-8 py-8">
                {/* Back Link */}
                <Link href={backHref} className="inline-flex items-center gap-2 text-sm text-neutral-400 hover:text-white mb-6 transition-colors">
                    <ArrowBackIcon sx={{ fontSize: '1rem' }} />
                    {quick ? 'Back to Dashboard' : 'Back to Sprint History'}
                </Link>

                <h1 className="mb-6 text-3xl font-bold text-white">{quick ? 'Quick Practice Summary' : summary.expired ? 'Time expired' : summary.status === 'ABANDONED' ? 'Sprint ended early' : 'Sprint Summary'}</h1>
                {error && <p role="alert" className="mb-4 text-sm text-rose-400">{error}</p>}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* LEFT COLUMN - Score Circle (4 cols) */}
                    <div className="lg:col-span-4 flex flex-col">
                        <div className="bg-[#1a1a1a] border border-neutral-800 rounded-2xl p-8 flex flex-col items-center justify-center relative overflow-hidden h-full">
                            {/* Background decoration */}
                            <div className="absolute inset-0 opacity-5">
                                <EmojiEventsIcon sx={{ fontSize: '8rem' }} className="text-white" />
                            </div>

                            <div className="mb-6 relative z-10">
                                <CircularProgress
                                    value={stats.accuracy}
                                    size={160}
                                    strokeWidth={12}
                                    color={isQuant ? 'text-amber-500' : 'text-violet-500'}
                                    trackColor="text-neutral-800"
                                >
                                    <div className="flex flex-col items-center">
                                        <span className="text-5xl font-bold text-white tracking-tighter">{stats.correct}</span>
                                        <span className="text-sm text-neutral-500 font-medium uppercase tracking-widest mt-1">/ {stats.total_questions}</span>
                                    </div>
                                </CircularProgress>
                            </div>

                            <div className="text-center relative z-10">
                                <div className={`inline-block px-3 py-1 rounded-lg bg-neutral-900/80 border border-neutral-800 text-sm font-bold ${performance.color} mb-2`}>
                                    {stats.attempted ? performance.label : 'No answers'}
                                </div>
                                <p className="text-sm text-neutral-400">{stats.attempted ? `${stats.accuracy}% Accuracy` : '— Accuracy'}</p>
                                {!quick && <p className="mt-2 font-semibold text-white">{summary.score.marks}/{summary.score.max_marks} marks</p>}
                                {!quick && <p className="mt-1 text-xs text-neutral-400">{summary.score.penalty ? `−${summary.score.penalty} marks per incorrect answer` : 'Negative marking off'}</p>}
                                <p className="mt-2 text-xs text-neutral-400">{stats.incorrect} incorrect · {stats.skipped} skipped · {stats.not_attempted} unanswered</p>
                                {typeof summary.previous_accuracy === 'number' && <p className="mt-1 text-xs text-neutral-400">Previous sprint accuracy {summary.previous_accuracy}%</p>}
                            </div>
                        </div>

                        {/* Quick Stats Grid */}
                        <div className="grid grid-cols-2 gap-3 mt-3">
                            <div className="bg-[#1a1a1a] border border-neutral-800 rounded-xl p-4">
                                <p className="text-xs text-neutral-500 uppercase tracking-wide mb-1">Avg Time</p>
                                <div className="flex items-baseline gap-1">
                                    <span className="text-xl font-bold text-white font-mono">{pace(stats.avg_time_ms)}</span>
                                    <span className="text-xs text-neutral-600">/q</span>
                                </div>
                            </div>
                            <div className="bg-[#1a1a1a] border border-neutral-800 rounded-xl p-4">
                                <p className="text-xs text-neutral-500 uppercase tracking-wide mb-1">{quick ? 'Time Used' : 'Target'}</p>
                                <div className="flex items-baseline gap-1">
                                    <span className="text-xl font-bold text-neutral-400 font-mono">{pace(quick ? stats.total_time_ms : summary.time_analysis.target_time_per_question)}</span>
                                    {!quick && <span className="text-xs text-neutral-600">/q</span>}
                                </div>
                            </div>
                            <div className="bg-[#1a1a1a] border border-neutral-800 rounded-xl p-4 col-span-2 flex items-center justify-between">
                                <div>
                                    <p className="text-xs text-neutral-500 uppercase tracking-wide">Difficulty</p>
                                    <p className="text-base font-bold text-white capitalize">{difficulty}</p>
                                    {!!summary.config.years?.length && <p className="mt-1 text-xs text-neutral-400">{summary.config.years.join(', ')}</p>}
                                </div>
                                <div className="text-right">
                                    <p className="text-xs text-neutral-500 uppercase tracking-wide">Subject</p>
                                    <p className={`text-base font-bold ${primaryColor}`}>{summary.config.subject}</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* MIDDLE COLUMN - Topic Breakdown (5 cols) */}
                    <div className="lg:col-span-5 flex flex-col">
                        <div className="bg-[#1a1a1a] border border-neutral-800 rounded-2xl p-6 h-full">
                            <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                                <TrendingUpIcon sx={{ fontSize: '1.25rem' }} className="text-neutral-400" />
                                Topic-Wise Breakdown
                            </h3>

                            {summary.topic_performance && summary.topic_performance.length > 0 ? (
                                <div className="space-y-5">
                                    {summary.topic_performance.map(tp => {
                                        let color = 'bg-rose-500';
                                        let textColor = 'text-rose-400';
                                        if (tp.accuracy >= 80) { color = 'bg-emerald-500'; textColor = 'text-emerald-400'; }
                                        else if (tp.accuracy >= 50) { color = 'bg-amber-500'; textColor = 'text-amber-400'; }

                                        return (
                                            <div key={tp.topic}>
                                                <div className="flex justify-between items-end mb-2">
                                                    <span className="text-sm font-medium text-neutral-300">{getTopicName(tp.topic)}</span>
                                                    <div className="text-right">
                                                        <span className={`text-sm font-bold ${textColor}`}>{tp.correct}/{tp.total}</span>
                                                        <span className="text-xs text-neutral-600 ml-1">({tp.accuracy}%)</span>
                                                    </div>
                                                </div>
                                                <div className="h-2 w-full bg-neutral-800 rounded-full overflow-hidden">
                                                    <div
                                                        className={`h-full ${color} transition-all duration-500`}
                                                        style={{ width: `${Math.max(tp.accuracy, 5)}%` }} // Min 5% so bar is visible
                                                    ></div>
                                                </div>
                                                <p className="mt-2 text-xs text-neutral-400">{tp.incorrect} incorrect · {tp.skipped} skipped{tp.not_attempted !== undefined ? ` · ${tp.not_attempted} unanswered` : ''} · {pace(tp.avg_time_ms)} average</p>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="h-40 flex items-center justify-center text-neutral-500 text-sm">
                                    No topic data available
                                </div>
                            )}

                            <div className="mt-8 pt-6 border-t border-neutral-800">
                                <dl className="grid grid-cols-2 gap-3 text-xs text-neutral-400">
                                    <div><dt>Correct answer average</dt><dd className="mt-1 font-mono text-white">{stats.correct ? pace(stats.avg_correct_ms) : '—'}</dd></div>
                                    <div><dt>Incorrect answer average</dt><dd className="mt-1 font-mono text-white">{stats.incorrect ? pace(stats.avg_incorrect_ms) : '—'}</dd></div>
                                    {!quick && <div><dt>Time used</dt><dd className="mt-1 font-mono text-white">{pace(stats.total_time_ms)}</dd></div>}
                                </dl>
                            </div>
                        </div>
                    </div>

                    {/* RIGHT COLUMN - Actions (3 cols) */}
                    <div className="lg:col-span-3 flex flex-col gap-3">
                        <div className="bg-[#1a1a1a] border border-neutral-800 rounded-2xl p-5 mb-2">
                            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4">Next Steps</h3>

                            <Link
                                href={`/sprint/${id}/review`}
                                className="w-full flex items-center justify-center gap-2 py-3.5 mb-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-semibold transition-all border border-neutral-700 hover:border-neutral-600 group"
                            >
                                <TargetIcon sx={{ fontSize: '1.1rem' }} className="text-neutral-400 group-hover:text-white transition-colors" />
                                Review Questions
                            </Link>

                            <div className="space-y-2">
                                <button type="button" onClick={() => void retry('all')} disabled={retrying} className={button}><RotateCcw className="h-4 w-4" /> Retry same questions</button>
                                {!quick && <>
                                    <button type="button" onClick={() => void retry('wrong')} disabled={retrying || stats.incorrect === 0} className={button}>Retry wrong</button>
                                    <button type="button" onClick={() => void retry('skipped')} disabled={retrying || stats.skipped + stats.not_attempted === 0} className={button}>Retry skipped &amp; unanswered</button>
                                </>}
                            </div>
                        </div>

                        {!quick && <Link
                            href="/sprint"
                            className={`w-full flex items-center justify-center gap-2 py-4 rounded-xl text-white font-bold shadow-lg transition-all ${isQuant
                                ? 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 shadow-amber-500/25'
                                : 'bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-400 hover:to-purple-500 shadow-violet-500/25'
                                }`}
                        >
                            <PlayArrowIcon sx={{ fontSize: '1.5rem' }} />
                            New Sprint
                        </Link>}

                        <Link
                            href={backHref}
                            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-neutral-400 hover:text-white transition-all hover:bg-neutral-900/50"
                        >
                            <ArrowBackIcon sx={{ fontSize: '1rem' }} />
                            <span className="text-sm">{quick ? 'Back to Dashboard' : 'Back to History'}</span>
                        </Link>
                    </div>
                </div>
            </main>
        </div>
    );
}
