'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Flame, Share2, Target, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import Header from '@/components/layout/Header';
import ActiveSessions from '@/components/dashboard/ActiveSessions';
import QuickPracticeCard from '@/components/dashboard/QuickPracticeCard';
import Heatmap from '@/components/dashboard/Heatmap';
import {
    accuracy, activeCount, activityStreak, attemptKinds, attemptLabels, bestActivityStreak, combineMetrics, pace, subjectLabels, subjects,
    weakTopics, weeklyTrends, type DashboardData, type DashboardSection,
} from '@/lib/dashboard-metrics';

const panel = 'min-w-0 rounded-2xl border border-white/10 bg-[#141414] p-4 sm:p-6';
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-40';

async function shareProgress(today: string, streak: number, attempted: number, acc: number | null) {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 560;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create the progress card.');
    context.fillStyle = '#141414';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#ffb951';
    context.font = 'bold 40px sans-serif';
    context.fillText('PrepLeague', 58, 85);
    context.fillStyle = '#ffffff';
    context.font = 'bold 64px sans-serif';
    context.fillText('SSC CGL practice progress', 58, 185);
    context.font = 'bold 58px sans-serif';
    [String(attempted), acc === null ? '—' : `${acc}%`, `${streak}d`].forEach((value, index) => context.fillText(value, 58 + index * 350, 325));
    context.fillStyle = '#c4c4c4';
    context.font = '29px sans-serif';
    ['First attempts', 'First-attempt accuracy', 'Current streak'].forEach((label, index) => context.fillText(label, 58 + index * 350, 375));
    context.fillText(today, 58, 493);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Could not export the progress card.');
    const file = new File([blob], 'prepleague-progress.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: 'PrepLeague practice progress', files: [file] });
    } else {
        const href = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = href;
        link.download = file.name;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(href), 1000);
    }
}

export default function DashboardPage() {
    const { user, loading } = useAuth();
    return <DashboardContent key={user?.id} userId={user?.id} loading={loading} />;
}

function DashboardContent({ userId, loading }: { userId?: string; loading: boolean }) {
    const [dashboard, setDashboard] = useState<DashboardData>();
    const [subject, setSubject] = useState<DashboardSection>('ALL');
    const [error, setError] = useState('');
    const [reload, setReload] = useState(0);
    const [onboarding, setOnboarding] = useState<string | null>(null);
    const [sharing, setSharing] = useState(false);
    const [shareError, setShareError] = useState('');

    useEffect(() => {
        if (!userId) return;
        const request = new AbortController();
        fetch('/api/user/dashboard', { signal: request.signal })
            .then(async response => {
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Could not load your progress.');
                setDashboard(data.dashboard);
                setError('');
                const key = `prepleague-dashboard-onboarding-${userId}`;
                try {
                    setOnboarding(localStorage.getItem(key) ? null : key);
                } catch {
                    setOnboarding(key);
                }
            })
            .catch(reason => { if (!request.signal.aborted) setError(reason.message); });
        return () => request.abort();
    }, [userId, reload]);

    const topics = dashboard?.topics.filter(topic => subject === 'ALL' || topic.subject === subject) ?? [];
    const primary = combineMetrics(topics.map(topic => topic.attempts.first));
    const today = dashboard?.heatmap.find(day => day.date === dashboard.today);
    const allStreak = dashboard ? activityStreak(dashboard.heatmap, dashboard.today, 'ALL') : 0;
    const allBestStreak = dashboard ? Math.max(bestActivityStreak(dashboard.heatmap, 'ALL'), dashboard.user.maxStreak) : 0;
    const trends = dashboard ? weeklyTrends(dashboard.trend, dashboard.heatmap, dashboard.today, subject) : [];
    const weak = weakTopics(topics).slice(0, 3);

    async function share() {
        if (!dashboard || sharing) return;
        setSharing(true);
        setShareError('');
        try {
            const combined = combineMetrics(dashboard.topics.map(topic => topic.attempts.first));
            await shareProgress(dashboard.today, allStreak, combined.total, accuracy(combined));
        } catch (reason) {
            if (!(reason instanceof Error && reason.name === 'AbortError')) setShareError('Could not share the progress card.');
        } finally {
            setSharing(false);
        }
    }

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200">
            <Header activePage="dashboard" />
            <main className="mx-auto max-w-7xl space-y-5 px-4 py-8 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div><h1 className="text-3xl font-bold text-white">Dashboard</h1>{dashboard && <p className="mt-1 text-sm text-neutral-400">Welcome, {dashboard.user.name}</p>}</div>
                    {dashboard && <button type="button" onClick={() => void share()} disabled={sharing} className={button}><Share2 className="h-4 w-4" />{sharing ? 'Preparing…' : 'Share progress'}</button>}
                </div>
                {shareError && <p role="alert" className="text-sm text-red-300">{shareError}</p>}
                {loading && <p role="status">Loading dashboard…</p>}
                {!loading && !userId && <p className={panel}><Link href="/login?redirect=%2Fdashboard" className="text-violet-300 underline">Sign in</Link> to track your prep.</p>}
                {userId && !dashboard && !error && <p role="status">Loading progress…</p>}
                {error && <p role="alert" className="text-sm text-red-300">{error} <button type="button" onClick={() => setReload(current => current + 1)} className="underline">Retry</button></p>}
                {userId && dashboard && <>
                    {onboarding && <section className="rounded-2xl border border-violet-400/30 bg-violet-500/10 p-4 sm:p-5">
                        <div className="flex items-start justify-between gap-4">
                            <div><h2 className="font-bold text-white">Set up your practice</h2><p className="mt-1 text-sm text-neutral-300">Choose a daily goal, solve a few questions, or start your first timed sprint.</p></div>
                            <button type="button" className={button} onClick={() => {
                                setOnboarding(null);
                                try {
                                    localStorage.setItem(onboarding, 'dismissed');
                                } catch {
                                    // The panel can still be dismissed for the current visit.
                                }
                            }}><X className="h-4 w-4" /> Skip</button>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2"><Link href="/settings#study-preferences" className={button}>Set goals</Link><Link href="/problems" className={button}>Browse questions</Link><Link href="/sprint" className={button}>Set up a sprint</Link></div>
                    </section>}
                    <ActiveSessions />
                    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
                        <section className={panel}>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <h2 className="flex items-center gap-2 font-bold text-white"><Target className="h-5 w-5 text-amber-400" /> Today’s goals</h2>
                                <Link href="/settings#study-preferences" className="text-sm text-violet-300 hover:underline">Edit goals</Link>
                            </div>
                            <div className="mt-4 grid gap-3 md:grid-cols-2">
                                {subjects.map(item => {
                                    const count = today ? activeCount(today, item) : 0;
                                    const goal = dashboard.goals[item];
                                    return (
                                        <div key={item} className="rounded-xl border border-white/10 p-3">
                                            <div className="flex justify-between gap-2 text-sm"><p>{subjectLabels[item]}</p><strong className="tabular-nums">{count}/{goal}</strong></div>
                                            <progress aria-label={`${subjectLabels[item]} daily goal`} value={Math.min(goal, count)} max={goal} className="mt-2 h-2 w-full accent-violet-500" />
                                        </div>
                                    );
                                })}
                            </div>
                            <p className="mt-4 flex items-center gap-2 text-sm text-neutral-300"><Flame className="h-4 w-4 text-amber-400" /> {allStreak} {allStreak === 1 ? 'day' : 'days'} in a row · Best {allBestStreak}</p>
                        </section>
                        <section className={panel}>
                            <h2 className="font-bold text-white">Problem of the day</h2>
                            {dashboard.problem ? <><p className="mt-3 text-sm text-neutral-400">{subjectLabels[dashboard.problem.subject]} · {dashboard.problem.topic} · {dashboard.problem.difficulty.toLowerCase()}</p>
                                <Link href={`/problems/${dashboard.problem.id}`} className={`${button} mt-4 bg-violet-600 hover:bg-violet-500`}>Solve today’s question <ArrowRight className="h-4 w-4" /></Link></>
                                : <p className="mt-3 text-sm text-neutral-400">No published questions available.</p>}
                        </section>
                    </div>
                    <div id="quick-practice" className="grid gap-4 md:grid-cols-2">
                        {subjects.map(item => <QuickPracticeCard key={item} subject={item}
                            questions_left={Math.max(0, dashboard.goals[item] - (today ? activeCount(today, item) : 0))}
                            weak_topics={weakTopics(dashboard.topics, item).slice(0, 3).map(topic => topic.display_name)} />)}
                    </div>
                    <Heatmap data={dashboard.heatmap} selectedSubject={subject} onSubjectChange={setSubject}
                        active_days={dashboard.heatmap.filter(day => activeCount(day, subject) > 0).length}
                        max_streak={subject === 'ALL' ? allBestStreak : bestActivityStreak(dashboard.heatmap, subject)} />
                    <section className={panel}>
                        <h2 className="font-bold text-white">Practice results</h2>
                        <div className="mt-4 grid gap-3 sm:grid-cols-3">
                            {attemptKinds.map(kind => {
                                const row = kind === 'first' ? primary : combineMetrics(topics.map(topic => topic.attempts[kind]));
                                const rate = accuracy(row);
                                const avg = pace(row);
                                return <div key={kind} className="rounded-xl border border-white/10 p-4"><h3 className="font-semibold text-white">{attemptLabels[kind]}</h3>
                                    <p className="mt-2 text-2xl font-bold text-violet-300">{rate === null ? '—' : `${rate}%`}</p>
                                    <p className="text-sm text-neutral-400">{row.correct}/{row.total} correct{avg !== null ? ` · ${(avg / 1000).toFixed(1)}s avg` : ''}</p>
                                </div>;
                            })}
                        </div>
                    </section>
                    <section className={panel}>
                        <h2 className="font-bold text-white">Four-week trends</h2>
                        <p className="mt-1 text-sm text-neutral-400">Accuracy and pace use first attempts. Active days include all answered practice.</p>
                        <div className="mt-4 overflow-x-auto">
                            <table className="w-full min-w-[480px] text-left text-sm">
                                <thead className="text-neutral-400"><tr><th>Week ending</th><th>Accuracy</th><th>Avg time</th><th>Active days</th></tr></thead>
                                <tbody>{trends.map(week => <tr key={week.end} className="border-t border-white/10">
                                    <th scope="row" className="py-3 font-medium">{week.end}</th><td>{week.accuracy === null ? '—' : `${week.accuracy}%`}</td>
                                    <td>{week.avgTimeMs === null ? '—' : `${(week.avgTimeMs / 1000).toFixed(1)}s`}</td><td>{week.activeDays}/7</td>
                                </tr>)}</tbody>
                            </table>
                        </div>
                    </section>
                    <div className="grid gap-5 lg:grid-cols-2">
                        <section className={panel}>
                            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold text-white">Recommended topics</h2><Link href="/dashboard/topics" className="text-sm text-violet-300 hover:underline">All topics</Link></div>
                            {!weak.length && <p className="mt-3 text-sm text-neutral-400">Recommendations appear for topics below 60% after at least three first attempts.</p>}
                            {weak.map(topic => <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3" key={`${topic.subject}:${topic.pattern}`}>
                                <div><p className="font-medium text-white">{topic.display_name}</p><p className="text-xs text-neutral-400">{accuracy(topic.attempts.first)}% accuracy · {topic.attempts.first.total} first attempts</p></div>
                                <Link href={`/problems?subject=${topic.subject}&pattern=${encodeURIComponent(topic.pattern)}`} className={button}>Practice</Link>
                            </div>)}
                        </section>
                        <section className={panel}>
                            <div className="flex justify-between gap-3"><h2 className="font-bold text-white">Recent activity</h2><Link href="/submissions" className="text-sm text-violet-300 hover:underline">Submissions</Link></div>
                            {!dashboard.recent.some(row => subject === 'ALL' || row.subject === subject) && <p className="mt-3 text-sm text-neutral-400">No answers yet.</p>}
                            {dashboard.recent.filter(row => subject === 'ALL' || row.subject === subject).slice(0, 6).map(row => (
                                <div className="flex flex-wrap justify-between gap-2 border-t border-white/10 py-3 text-sm first:mt-3" key={row.id}>
                                    {row.questionId ? <Link href={`/problems/${row.questionId}`} className="text-white hover:underline">{row.topic}</Link> : <span>{row.topic}</span>}
                                    <span className="text-neutral-400"><span className={row.correct ? 'text-emerald-300' : 'text-red-300'}>{row.correct ? 'Correct' : 'Incorrect'}</span> · {attemptLabels[row.kind]}</span>
                                </div>
                            ))}
                        </section>
                    </div>
                </>}
            </main>
        </div>
    );
}
