'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import Header from '@/components/layout/Header';
import { useAuth } from '@/contexts/AuthContext';
import { accuracy, attemptKinds, attemptLabels, normalizeSection, pace, subjectLabels, type AttemptKind, type DashboardData, type DashboardSection } from '@/lib/dashboard-metrics';

const selectClass = 'min-h-11 rounded-xl border border-white/15 bg-neutral-900 px-3 text-sm text-white';

export default function TopicPerformancePage() {
    const { user, loading } = useAuth();
    return <TopicPerformanceContent key={user?.id} userId={user?.id} loading={loading} />;
}

function TopicPerformanceContent({ userId, loading }: { userId?: string; loading: boolean }) {
    const [topics, setTopics] = useState<DashboardData['topics']>();
    const [subject, setSubject] = useState<DashboardSection>('ALL');
    const [kind, setKind] = useState<AttemptKind>('first');
    const [query, setQuery] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        if (!userId) return;
        const request = new AbortController();
        fetch('/api/user/dashboard', { signal: request.signal })
            .then(async response => {
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Could not load topic performance.');
                setTopics(data.dashboard.topics);
            })
            .catch(reason => { if (!request.signal.aborted) setError(reason.message); });
        return () => request.abort();
    }, [userId]);

    const rows = (topics ?? []).filter(topic => (subject === 'ALL' || topic.subject === subject)
        && topic.display_name.toLowerCase().includes(query.trim().toLowerCase()));
    rows.sort((a, b) => Number(b.attempts[kind].total > 0) - Number(a.attempts[kind].total > 0)
        || (accuracy(a.attempts[kind]) ?? 100) - (accuracy(b.attempts[kind]) ?? 100) || a.display_name.localeCompare(b.display_name));
    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200">
            <Header activePage="dashboard" />
            <main className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6">
                <Link href="/dashboard" className="inline-flex min-h-9 items-center gap-2 text-sm text-neutral-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Dashboard</Link>
                <h1 className="text-2xl font-bold text-white">Topic performance</h1>
                {!loading && !userId && <p><Link href="/login?redirect=%2Fdashboard%2Ftopics" className="text-violet-300 underline">Sign in</Link> to see your topic performance.</p>}
                {userId && !topics && !error && <p role="status">Loading topics…</p>}
                {error && <p role="alert" className="text-red-300">{error}</p>}
                {userId && topics && <>
                    <div className="flex flex-wrap gap-3">
                        <label className="flex flex-col gap-1 text-xs text-neutral-400">Subject<select className={selectClass} value={subject} onChange={event => setSubject(normalizeSection(event.target.value))}>
                            <option value="ALL">All subjects</option><option value="QUANT">Quant</option><option value="REASONING">Reasoning</option>
                        </select></label>
                        <label className="flex flex-col gap-1 text-xs text-neutral-400">Attempt type<select className={selectClass} value={kind} onChange={event => setKind(event.target.value as AttemptKind)}>
                            {attemptKinds.map(item => <option key={item} value={item}>{attemptLabels[item]}</option>)}
                        </select></label>
                        <label className="flex min-w-0 flex-col gap-1 text-xs text-neutral-400">Search<input className={selectClass} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Topic name" /></label>
                    </div>
                    <section className="min-w-0 overflow-x-auto rounded-2xl border border-white/10 bg-[#141414]">
                        {rows.length ? <table className="w-full min-w-[600px] text-left text-sm">
                            <thead className="text-neutral-400"><tr><th className="p-4">Topic</th><th className="px-3">Correct</th><th className="px-3">Accuracy</th><th className="px-3">Avg time</th><th className="px-3">Question bank</th></tr></thead>
                            <tbody>{rows.map(topic => {
                                const metrics = topic.attempts[kind];
                                const rate = accuracy(metrics);
                                const avg = pace(metrics);
                                return <tr key={`${topic.subject}:${topic.pattern}`} className="border-t border-white/10">
                                    <th scope="row" className="p-4 font-medium text-white">{topic.available > 0 && topic.pattern ? <Link href={`/problems?subject=${topic.subject}&pattern=${encodeURIComponent(topic.pattern)}`} className="hover:underline">{topic.display_name}</Link> : topic.display_name}
                                        <span className="block text-xs font-normal text-neutral-400">{subjectLabels[topic.subject]}</span></th>
                                    <td className="px-3">{metrics.correct}/{metrics.total}</td>
                                    <td className="px-3">{rate === null ? '—' : `${rate}%`}</td>
                                    <td className="px-3">{avg === null ? '—' : `${(avg / 1000).toFixed(1)}s`}</td>
                                    <td className="px-3">{topic.available}</td>
                                </tr>;
                            })}</tbody>
                        </table> : <p className="p-4 text-sm text-neutral-400">No topics match your filters.</p>}
                    </section>
                </>}
            </main>
        </div>
    );
}
