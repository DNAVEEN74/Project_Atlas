'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Share2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { BoltIcon, TargetIcon } from '@/components/icons';
import Header from '@/components/layout/Header';
import ActiveSessions from '@/components/dashboard/ActiveSessions';
import QuickPracticeCard from '@/components/dashboard/QuickPracticeCard';
import DailyProgressHero from '@/components/dashboard/DailyProgressHero';
import Statistics from '@/components/dashboard/Statistics';
import Heatmap from '@/components/dashboard/Heatmap';
import TopicPerformance from '@/components/dashboard/TopicPerformance';
import RecentActivity from '@/components/dashboard/RecentActivity';
import {
    accuracy, activeCount, activityStreak, attemptKinds, attemptLabels, bestActivityStreak, combineMetrics, pace, subjectLabels, subjects,
    weakTopics, weeklyTrends, type DashboardData, type DashboardSection,
} from '@/lib/dashboard-metrics';

const panel = 'min-w-0 rounded-[24px] border border-[#1f1f1f] bg-[#141414] p-4 sm:p-6';
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#36343B] px-4 py-2 text-sm font-medium text-[#E6E1E5] transition-colors hover:bg-[#4A4458] disabled:opacity-40';
const primaryButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#FFB951] px-4 py-2 text-sm font-medium text-[#452B00] transition-colors hover:bg-[#FFDE9C]';
const actionLink = 'text-sm font-medium text-[#FFB951] transition-colors hover:text-[#FFDE9C]';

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
    const quantSolved = today ? activeCount(today, 'QUANT') : 0;
    const reasoningSolved = today ? activeCount(today, 'REASONING') : 0;
    const allStreak = dashboard ? activityStreak(dashboard.heatmap, dashboard.today, 'ALL') : 0;
    const allBestStreak = dashboard ? Math.max(bestActivityStreak(dashboard.heatmap, 'ALL'), dashboard.user.maxStreak) : 0;
    const streak = dashboard && subject !== 'ALL' ? activityStreak(dashboard.heatmap, dashboard.today, subject) : allStreak;
    const maxStreak = dashboard && subject !== 'ALL' ? bestActivityStreak(dashboard.heatmap, subject) : allBestStreak;
    const trends = dashboard ? weeklyTrends(dashboard.trend, dashboard.heatmap, dashboard.today, subject) : [];
    const recommended = new Set(weakTopics(topics).slice(0, 3).map(topic => `${topic.subject}:${topic.pattern}`));
    const topicStats = topics.filter(topic => topic.attempts.first.total > 0).map(topic => {
        const { total, correct } = topic.attempts.first;
        const rate = correct / total;
        const time = pace(topic.attempts.first);
        const isRecommended = recommended.has(`${topic.subject}:${topic.pattern}`);
        const pacingCategory = time === null ? undefined : time <= 36000
            ? (rate > 0.65 ? undefined : 'CARELESS_ERRORS')
            : (rate > 0.65 ? 'NEEDS_SPEED' : 'NEEDS_REVIEW');
        return { ...topic, total, correct, accuracy: rate, pacing_category: pacingCategory, recommended: isRecommended };
    }).sort((a, b) => Number(b.recommended) - Number(a.recommended) || a.accuracy - b.accuracy);
    const recent = dashboard?.recent.filter(row => subject === 'ALL' || row.subject === subject) ?? [];
    const isNewUser = dashboard && dashboard.recent.length === 0 && dashboard.heatmap.every(day => day.questions_solved === 0);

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

    function dismissOnboarding() {
        if (!onboarding) return;
        setOnboarding(null);
        try {
            localStorage.setItem(onboarding, 'dismissed');
        } catch {
            // The panel can still be dismissed for the current visit.
        }
    }

    return (
        <div className="min-h-screen bg-[#0a0a0a]">
            <Header activePage="dashboard" />
            <main aria-label="Dashboard" className="max-w-7xl mx-auto px-4 md:px-6 py-8 space-y-6">
                {(loading || (userId && !dashboard && !error)) && (
                    <div role="status" aria-label="Loading dashboard" className="space-y-6">
                        <div className="h-[220px] bg-[#141414] border border-[#1f1f1f] rounded-[32px] animate-pulse" />
                        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                            <div className="h-[300px] bg-[#141414] border border-[#1f1f1f] rounded-[24px] animate-pulse" />
                            <div className="lg:col-span-3 h-[300px] bg-[#141414] border border-[#1f1f1f] rounded-[24px] animate-pulse" />
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            <div className="h-[400px] bg-[#141414] border border-[#1f1f1f] rounded-[24px] animate-pulse" />
                            <div className="h-[400px] bg-[#141414] border border-[#1f1f1f] rounded-[24px] animate-pulse" />
                        </div>
                    </div>
                )}
                {!loading && !userId && <p className={panel}><Link href="/login?redirect=%2Fdashboard" className={actionLink}>Sign in</Link> to track your prep.</p>}
                {error && <p role="alert" className={panel}>{error} <button type="button" onClick={() => setReload(current => current + 1)} className={actionLink}>Retry</button></p>}
                {shareError && <p role="alert" className="text-sm text-[#FFB4AB]">{shareError}</p>}
                {userId && dashboard && <>
                    <ActiveSessions />
                    {isNewUser && (
                        <div className="max-w-3xl mx-auto px-4 md:px-6 py-24 text-center">
                            <div className="text-6xl mb-6" aria-hidden="true">🚀</div>
                            <h1 className="text-3xl font-medium tracking-tight text-[#E6E1E5] mb-4">Welcome to your Dashboard!</h1>
                            <p className="text-[#938F99] mb-10 text-lg leading-relaxed">
                                Your stats, streaks, and analytics will appear here once you start solving questions.<br />
                                Go solve your first problem to get started!
                            </p>
                            <div className="flex flex-col sm:flex-row gap-4 justify-center">
                                <Link href="/problems" className="px-8 py-4 bg-[#FFB951] text-[#452B00] font-medium rounded-full hover:bg-[#FFB951]/90 transition-colors shadow-sm">Browse Problems</Link>
                                <Link href="/sprint" className="px-8 py-4 bg-[#36343B] text-[#E6E1E5] font-medium rounded-full hover:bg-[#4A4458] transition-colors border border-transparent">Try Sprint Mode</Link>
                            </div>
                            {onboarding && <div className="mt-4 flex items-center justify-center gap-4">
                                <Link href="/settings#study-preferences" className={actionLink}>Set goals</Link>
                                <button type="button" onClick={dismissOnboarding} className="text-sm text-[#CAC4D0] hover:text-[#E6E1E5]">Skip setup</button>
                            </div>}
                        </div>
                    )}
                    {onboarding && !isNewUser && <section className={panel}>
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <h2 className="flex items-center gap-2 text-lg font-bold text-[#E6E1E5]"><TargetIcon className="h-5 w-5 text-[#FFB951]" /> Set up your practice</h2>
                                <p className="mt-1 text-sm text-[#938F99]">Choose a daily goal, solve a few questions, or start your first timed sprint.</p>
                            </div>
                            <button type="button" className={button} onClick={dismissOnboarding}><X className="h-4 w-4" /> Skip</button>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2">
                            <Link href="/settings#study-preferences" className={primaryButton}>Set goals</Link>
                            <Link href="/problems" className={button}>Browse questions</Link>
                            <Link href="/sprint" className={button}>Set up a sprint</Link>
                        </div>
                    </section>}
                    <div id="quick-practice" className="grid gap-4 md:grid-cols-2">
                        {subjects.map(item => <QuickPracticeCard key={item} subject={item}
                            questions_left={Math.max(0, dashboard.goals[item] - (today ? activeCount(today, item) : 0))}
                            weak_topics={weakTopics(dashboard.topics, item).slice(0, 3).map(topic => topic.display_name)} />)}
                    </div>
                    <DailyProgressHero
                        date={dashboard.today}
                        dailyGoal={dashboard.goals.QUANT + dashboard.goals.REASONING}
                        dailySolved={today ? activeCount(today, 'ALL') : 0}
                        quantGoal={dashboard.goals.QUANT}
                        quantSolved={quantSolved}
                        reasoningGoal={dashboard.goals.REASONING}
                        reasoningSolved={reasoningSolved}
                        streak={streak}
                        maxStreak={maxStreak}
                        weakTopicsQuant={weakTopics(dashboard.topics, 'QUANT').slice(0, 3).map(topic => ({ topic: topic.display_name }))}
                        weakTopicsReasoning={weakTopics(dashboard.topics, 'REASONING').slice(0, 3).map(topic => ({ topic: topic.display_name }))}
                        actions={<>
                            <Link href="/settings#study-preferences" className={actionLink}>Edit goals</Link>
                            <button type="button" onClick={() => void share()} disabled={sharing} className={actionLink + ' inline-flex items-center gap-1.5 disabled:opacity-40'}>
                                <Share2 className="h-4 w-4" /> {sharing ? 'Preparing…' : 'Share progress'}
                            </button>
                        </>}
                    />
                    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                        <Statistics accuracy={primary.total > 0 ? primary.correct / primary.total : null} total_solved={primary.correct}
                            streak={streak} max_streak={maxStreak} sprint_discipline={dashboard.sprintDiscipline} />
                        <Heatmap className="min-w-0 lg:col-span-3" data={dashboard.heatmap} selectedSubject={subject} onSubjectChange={setSubject}
                            active_days={dashboard.heatmap.filter(day => activeCount(day, subject) > 0).length} max_streak={maxStreak} />
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <TopicPerformance stats={topicStats} selectedSubject={subject} className="min-w-0" />
                        <RecentActivity attempts={recent} className="min-w-0" />
                    </div>

                    <section className={panel}>
                        <div className="flex flex-wrap items-center justify-between gap-4">
                            <div>
                                <h2 className="flex items-center gap-2 text-lg font-bold text-[#E6E1E5]"><BoltIcon className="h-5 w-5 text-[#FFB951]" /> Problem of the day</h2>
                                {dashboard.problem ? <p className="mt-1 text-sm text-[#938F99]">{subjectLabels[dashboard.problem.subject]} · {dashboard.problem.topic} · {dashboard.problem.difficulty.toLowerCase()}</p>
                                    : <p className="mt-1 text-sm text-[#938F99]">No published questions available.</p>}
                            </div>
                            {dashboard.problem && <Link href={'/problems/' + dashboard.problem.id} className={primaryButton}>Solve today’s question <ArrowRight className="h-4 w-4" /></Link>}
                        </div>
                    </section>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <section className={panel}>
                            <h2 className="text-lg font-bold text-[#E6E1E5]">Practice results</h2>
                            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                                {attemptKinds.map(kind => {
                                    const row = kind === 'first' ? primary : combineMetrics(topics.map(topic => topic.attempts[kind]));
                                    const rate = accuracy(row);
                                    const avg = pace(row);
                                    return (
                                        <div key={kind} className="rounded-[24px] border border-[#1f1f1f] p-4">
                                            <h3 className="text-xs font-medium tracking-wide text-[#CAC4D0]">{attemptLabels[kind]}</h3>
                                            <p className="mt-2 text-3xl font-medium tracking-tight text-[#E6E1E5]">{rate === null ? '—' : rate + '%'}</p>
                                            <p className="mt-1 text-xs text-[#938F99]">{row.correct}/{row.total} correct{avg !== null ? ' · ' + (avg / 1000).toFixed(1) + 's avg' : ''}</p>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                        <section className={panel}>
                            <h2 className="text-lg font-bold text-[#E6E1E5]">Four-week trends</h2>
                            <p className="mt-1 text-sm text-[#938F99]">Accuracy and pace use first attempts. Active days include all answered practice.</p>
                            <div className="mt-4 overflow-x-auto">
                                <table className="w-full min-w-[285px] text-left text-xs sm:text-sm">
                                    <thead className="text-[#938F99]"><tr><th scope="col">Week ending</th><th scope="col">Accuracy</th><th scope="col">Avg time</th><th scope="col">Active days</th></tr></thead>
                                    <tbody>{trends.map(week => <tr key={week.end} className="border-t border-[#1f1f1f] text-[#CAC4D0]">
                                        <th scope="row" className="py-3 font-medium">{week.end}</th><td>{week.accuracy === null ? '—' : week.accuracy + '%'}</td>
                                        <td>{week.avgTimeMs === null ? '—' : (week.avgTimeMs / 1000).toFixed(1) + 's'}</td><td>{week.activeDays}/7</td>
                                    </tr>)}</tbody>
                                </table>
                            </div>
                        </section>
                    </div>
                </>}
            </main>
        </div>
    );
}
