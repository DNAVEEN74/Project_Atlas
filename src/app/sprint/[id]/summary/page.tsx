'use client';

import { trackProductEvent } from '@/lib/product-analytics';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bolt, RotateCcw } from 'lucide-react';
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

const panel = 'rounded-2xl border border-white/10 bg-[#141414] p-4 sm:p-6';
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-40';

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

    const stats = summary?.stats;
    const quick = summary?.type === 'QUICK_PRACTICE';
    const metadata = summary ? [
        summary.config.subject === 'QUANT' ? 'Quantitative Aptitude' : 'Reasoning',
        summary.config.difficulties?.length ? summary.config.difficulties.map(level => level.toLowerCase()).join(', ') : summary.config.difficulty.toLowerCase(),
        summary.config.years?.join(', '),
    ].filter(Boolean).join(' · ') : '';

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200">
            <Header activePage="sprint" />
            <main className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6">
                <Link className="text-sm font-semibold text-neutral-400 hover:text-white" href={quick ? '/dashboard' : '/sprint/history'}>{quick ? 'Dashboard' : 'Sprint History'}</Link>
                {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
                {!summary && !error && <p role="status">Loading results…</p>}
                {summary && stats && <>
                    <section className={panel}>
                        <h1 className="flex items-center gap-2 text-2xl font-bold text-white"><Bolt className="h-6 w-6 fill-amber-500 text-amber-500" />
                            {quick ? 'Quick Practice Summary' : summary.expired ? 'Time expired' : summary.status === 'ABANDONED' ? 'Sprint ended early' : 'Sprint Summary'}
                        </h1>
                        <p className="mt-2 text-sm text-neutral-400">{metadata}</p>
                        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                            {!quick && <div className="rounded-xl bg-black/30 p-3"><p className="text-xs text-neutral-400">Marks</p><p className="mt-1 text-xl font-bold text-amber-300">{summary.score.marks}/{summary.score.max_marks}</p></div>}
                            <div className="rounded-xl bg-black/30 p-3"><p className="text-xs text-neutral-400">Correct answers</p><p className="mt-1 text-xl font-bold text-white">{stats.correct}/{stats.total_questions}</p></div>
                            <div className="rounded-xl bg-black/30 p-3"><p className="text-xs text-neutral-400">{quick ? 'Accuracy' : 'Answer accuracy'}</p><p className="mt-1 text-xl font-bold text-white">{stats.attempted ? `${stats.accuracy}%` : '—'}</p></div>
                            <div className="rounded-xl bg-black/30 p-3"><p className="text-xs text-neutral-400">Time used</p><p className="mt-1 text-xl font-bold text-white">{pace(stats.total_time_ms)}</p></div>
                        </div>
                        <p className="mt-4 text-sm text-neutral-300">{stats.incorrect} incorrect · {stats.skipped} skipped · {stats.not_attempted} unanswered</p>
                        {!quick && <p className="mt-1 text-sm text-neutral-400">{summary.score.penalty > 0 ? `−${summary.score.penalty} marks per incorrect answer` : 'Negative marking off'}</p>}
                        {typeof summary.previous_accuracy === 'number' && <p className="mt-1 text-sm text-neutral-400">Previous sprint in this subject and difficulty: {summary.previous_accuracy}% accuracy.</p>}
                    </section>
                    <section className={panel}>
                        <h2 className="font-bold text-white">Pace</h2>
                        <dl className="mt-3 grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
                            <div><dt className="text-neutral-400">Average per question</dt><dd>{pace(stats.avg_time_ms)}</dd></div>
                            <div><dt className="text-neutral-400">Correct answers</dt><dd>{stats.correct ? pace(stats.avg_correct_ms) : '—'}</dd></div>
                            <div><dt className="text-neutral-400">Incorrect answers</dt><dd>{stats.incorrect ? pace(stats.avg_incorrect_ms) : '—'}</dd></div>
                            {!quick && <div><dt className="text-neutral-400">Target per question</dt><dd>{pace(summary.time_analysis.target_time_per_question)}</dd></div>}
                        </dl>
                    </section>
                    {!!summary.topic_performance.length && <section className={panel}>
                        <h2 className="font-bold text-white">Topic breakdown</h2>
                        <div className="mt-3 overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="text-neutral-400"><tr><th className="pr-4">Topic</th><th className="px-2">Correct</th><th className="px-2">Incorrect</th><th className="px-2">Skipped</th><th className="px-2">Unanswered</th><th className="px-2">Avg time</th></tr></thead>
                                <tbody>{summary.topic_performance.map(topic => <tr key={topic.topic} className="border-t border-white/10">
                                    <th scope="row" className="py-3 pr-4 font-medium text-white">{getTopicName(topic.topic)}</th><td className="px-2">{topic.correct}/{topic.total}</td>
                                    <td className="px-2">{topic.incorrect}</td><td className="px-2">{topic.skipped}</td><td className="px-2">{topic.not_attempted ?? '—'}</td><td className="px-2">{pace(topic.avg_time_ms)}</td>
                                </tr>)}</tbody>
                            </table>
                        </div>
                    </section>}
                    <div className="flex flex-wrap gap-2">
                        <Link href={`/sprint/${id}/review`} className={`${button} bg-violet-600 hover:bg-violet-500`}>Review answers</Link>
                        <button type="button" disabled={retrying} onClick={() => void retry('all')} className={button}><RotateCcw className="h-4 w-4" /> Retry same questions</button>
                        {!quick && <>
                            <button type="button" disabled={retrying || stats.incorrect === 0} onClick={() => void retry('wrong')} className={button}>Retry wrong</button>
                            <button type="button" disabled={retrying || stats.skipped + stats.not_attempted === 0} onClick={() => void retry('skipped')} className={button}>Retry skipped &amp; unanswered</button>
                            <Link href="/sprint" className={button}>New sprint</Link>
                        </>}
                    </div>
                </>}
            </main>
        </div>
    );
}
