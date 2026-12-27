"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { accuracy, attemptKinds, attemptLabels, normalizeSection, pace, subjectLabels, type AttemptKind, type DashboardData, type DashboardSection, type TopicMetrics } from '@/lib/dashboard-metrics';
import { CustomSelect } from '@/components/ui/CustomSelect';
import Header from '@/components/layout/Header';
import { ChevronLeftIcon, BarChartIcon, TargetIcon, WarningIcon, TrendingUpIcon, CheckCircleIcon, BookIcon } from '@/components/icons';
import { ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, Tooltip } from 'recharts';
import { motion } from 'framer-motion';

type TopicStat = TopicMetrics & { total: number; correct: number; accuracy: number; avg: number | null };

export default function TopicPerformancePage() {
    const { user, loading } = useAuth();
    return <TopicPerformanceContent key={user?.id} userId={user?.id} loading={loading} />;
}

function TopicPerformanceContent({ userId, loading }: { userId?: string; loading: boolean }) {
    const [topics, setTopics] = useState<DashboardData['topics']>();
    const [subjectFilter, setSubjectFilter] = useState<DashboardSection>('ALL');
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

    const filteredTopics = (topics ?? [])
        .filter(topic => (subjectFilter === 'ALL' || topic.subject === subjectFilter)
            && topic.display_name.toLowerCase().includes(query.trim().toLowerCase()))
        .map(topic => {
            const metrics = topic.attempts[kind];
            return { ...topic, total: metrics.total, correct: metrics.correct, accuracy: accuracy(metrics) ?? 0, avg: pace(metrics) };
        });
    const mastered = filteredTopics.filter(topic => topic.total > 0 && topic.accuracy >= 80).sort((a, b) => b.accuracy - a.accuracy);
    const improving = filteredTopics.filter(topic => topic.total > 0 && topic.accuracy >= 50 && topic.accuracy < 80).sort((a, b) => b.accuracy - a.accuracy);
    const needsWork = filteredTopics.filter(topic => topic.total > 0 && topic.accuracy < 50).sort((a, b) => a.accuracy - b.accuracy);
    const notStarted = filteredTopics.filter(topic => topic.total === 0).sort((a, b) => a.display_name.localeCompare(b.display_name));
    const radarData = filteredTopics.filter(topic => topic.total > 0).sort((a, b) => b.total - a.total).slice(0, 6).map(topic => ({
        subject: topic.display_name.length > 15 ? topic.display_name.slice(0, 15) + '…' : topic.display_name,
        accuracy: topic.accuracy
    }));

    const containerVariants = {
        hidden: { opacity: 0 },
        show: {
            opacity: 1,
            transition: { staggerChildren: 0.05 }
        }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 20 },
        show: { opacity: 1, y: 0 }
    };

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200">
            <Header activePage="dashboard" />

            <main className="w-full px-6 lg:px-12 py-8">
                <div className="max-w-6xl mx-auto">
                    {/* Top App Bar & Navigation */}
                    <div className="mb-10">
                        <Link href="/dashboard" className="inline-flex items-center gap-2 text-[#CAC4D0] hover:text-[#E6E1E5] transition-colors mb-4 rounded-full px-3 py-1.5 hover:bg-[#1f1f1f] -ml-3">
                            <ChevronLeftIcon sx={{ fontSize: '1.25rem' }} />
                            <span className="font-medium text-sm tracking-wide">Back to Dashboard</span>
                        </Link>
                        <h1 className="text-4xl md:text-5xl font-medium tracking-tight text-[#E6E1E5] flex items-center gap-4">
                            <BarChartIcon className="text-indigo-400 w-10 h-10 shrink-0" />
                            Topic Performance
                        </h1>
                    </div>

                    {loading || userId && !topics && !error ? <div role="status" className="flex justify-center p-16"><span className="sr-only">Loading topics…</span><div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent" /></div>
                        : !userId ? <p><Link href="/login?redirect=%2Fdashboard%2Ftopics" className="text-indigo-300 underline">Sign in</Link> to see your topic performance.</p>
                        : error ? <p role="alert" className="text-rose-300">{error}</p> : <>

                    {/* Top Level: Radar Chart + Controls */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-12">
                        {/* The Skill Web */}
                        <div className="lg:col-span-2 bg-[#141414] rounded-[24px] border border-[#1f1f1f] p-6 flex flex-col relative overflow-hidden">
                            <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/5 blur-[100px] rounded-full pointer-events-none"></div>
                            <h3 className="text-lg font-bold text-white mb-2 flex items-center gap-2">
                                <TargetIcon className="text-indigo-400 w-5 h-5" />
                                Performance Overview
                            </h3>
                            <p className="text-sm text-neutral-400 mb-6">Your accuracy mapped across your top 6 most practiced topics.</p>

                            <div className="w-full h-[300px]">
                                {radarData.length >= 3 ? (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                                            <PolarGrid stroke="#333" />
                                            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                                            <PolarAngleAxis dataKey="subject" tick={{ fill: '#888', fontSize: 11 }} />
                                            <Tooltip
                                                contentStyle={{ backgroundColor: '#1a1a1a', border: '1px solid #333', borderRadius: '12px' }}
                                                itemStyle={{ color: '#818cf8', fontWeight: 'bold' }}
                                            />
                                            <Radar name="Accuracy" dataKey="accuracy" stroke="#818cf8" fill="#818cf8" fillOpacity={0.3} />
                                        </RadarChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-neutral-500">
                                        Practice more topics to unlock your Performance Overview.
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Controls & Quick Stats */}
                        <div className="bg-[#141414] rounded-[24px] border border-[#1f1f1f] p-6 flex flex-col justify-between">
                            <div>
                                <h3 className="text-lg font-bold text-white mb-6">Filter Options</h3>
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <p className="text-xs font-bold text-neutral-500 uppercase tracking-widest">Filter by Subject</p>
                                        <CustomSelect
                                            value={subjectFilter}
                                            onChange={value => setSubjectFilter(normalizeSection(value))}
                                            options={[
                                                { value: 'ALL', label: 'All Subjects' },
                                                { value: 'QUANT', label: 'Quantitative Aptitude' },
                                                { value: 'REASONING', label: 'Reasoning' }
                                            ]}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">Attempt Type</p>
                                        <CustomSelect value={kind} onChange={value => setKind(value as AttemptKind)} options={attemptKinds.map(value => ({ value, label: attemptLabels[value] }))} />
                                    </div>
                                    <label className="block space-y-2">
                                        <span className="text-xs font-bold uppercase tracking-widest text-neutral-500">Search</span>
                                        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Topic name" className="block h-12 w-full rounded-full border border-[#1f1f1f] bg-[#141414] px-4 text-sm text-neutral-200 outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/20" />
                                    </label>
                                </div>
                            </div>

                            <div className="mt-8 pt-6 border-t border-[#1f1f1f]">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="bg-[#0a0a0a] p-4 rounded-[16px] border border-[#1f1f1f]">
                                        <div className="text-2xl font-black text-white">{mastered.length}</div>
                                        <div className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest mt-1">Mastered</div>
                                    </div>
                                    <div className="bg-[#0a0a0a] p-4 rounded-[16px] border border-[#1f1f1f]">
                                        <div className="text-2xl font-black text-white">{needsWork.length}</div>
                                        <div className="text-[10px] font-bold text-rose-500 uppercase tracking-widest mt-1">Critical</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Mastered Section */}
                    {mastered.length > 0 && (
                        <div className="mb-12">
                            <h2 className="text-xl font-black text-emerald-500 mb-6 flex items-center gap-2">
                                <CheckCircleIcon className="w-6 h-6" /> Mastered
                            </h2>
                            <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                                {mastered.map((topic: TopicStat) => (
                                    <motion.div key={topic.subject + ':' + topic.pattern} variants={itemVariants} className="h-full">
                                        <TopicCard topic={topic} />
                                    </motion.div>
                                ))}
                            </motion.div>
                        </div>
                    )}

                    {/* Improving Section */}
                    {improving.length > 0 && (
                        <div className="mb-12">
                            <h2 className="text-xl font-black text-amber-500 mb-6 flex items-center gap-2">
                                <TrendingUpIcon className="w-6 h-6" /> Improving
                            </h2>
                            <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                                {improving.map((topic: TopicStat) => (
                                    <motion.div key={topic.subject + ':' + topic.pattern} variants={itemVariants} className="h-full">
                                        <TopicCard topic={topic} />
                                    </motion.div>
                                ))}
                            </motion.div>
                        </div>
                    )}

                    {/* Needs Work Section */}
                    {needsWork.length > 0 && (
                        <div className="mb-12">
                            <h2 className="text-xl font-black text-rose-500 mb-6 flex items-center gap-2">
                                <WarningIcon className="w-6 h-6" /> Needs Work
                            </h2>
                            <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                                {needsWork.map((topic: TopicStat) => (
                                    <motion.div key={topic.subject + ':' + topic.pattern} variants={itemVariants} className="h-full">
                                        <TopicCard topic={topic} />
                                    </motion.div>
                                ))}
                            </motion.div>
                        </div>
                    )}

                    {/* Not Started Section */}
                    {notStarted.length > 0 && (
                        <div className="mb-12 opacity-70 hover:opacity-100 transition-opacity">
                            <h2 className="text-xl font-black text-neutral-500 mb-6 flex items-center gap-2">
                                <BookIcon className="w-6 h-6" /> Not Started
                            </h2>
                            <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                                {notStarted.map((topic: TopicStat) => (
                                    <motion.div key={topic.subject + ':' + topic.pattern} variants={itemVariants} className="h-full">
                                        <TopicCard topic={topic} />
                                    </motion.div>
                                ))}
                            </motion.div>
                        </div>
                    )}
                    {!filteredTopics.length && <p className="text-sm text-neutral-400">No topics match your filters.</p>}
                    </>}
                </div>
            </main>
        </div>
    );
}

function TopicCard({ topic }: { topic: TopicStat }) {
    const isNotStarted = topic.total === 0;

    let colorClass = 'text-neutral-500';
    let progressBg = 'bg-neutral-800';
    let progressFill = 'bg-neutral-600';

    if (!isNotStarted) {
        if (topic.accuracy >= 80) {
            colorClass = 'text-emerald-500';
            progressBg = 'bg-emerald-500/10';
            progressFill = 'bg-emerald-500';
        }
        else if (topic.accuracy >= 50) {
            colorClass = 'text-amber-500';
            progressBg = 'bg-amber-500/10';
            progressFill = 'bg-amber-500';
        }
        else {
            colorClass = 'text-rose-500';
            progressBg = 'bg-rose-500/10';
            progressFill = 'bg-rose-500';
        }
    }

    return (
        <div className="bg-[#141414] hover:bg-[#1f1f1f] border border-[#1f1f1f] hover:border-[#1f1f1f] rounded-[24px] p-6 transition-all duration-200 flex flex-col h-full group">
            <div className="flex justify-between items-start gap-4 mb-6">
                <div className="flex-1">
                    <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-widest mb-1.5 block">
                        {subjectLabels[topic.subject]}
                    </span>
                    <h4 className="font-medium text-[#E6E1E5] text-[18px] leading-relaxed line-clamp-2" title={topic.display_name}>
                        {topic.display_name}
                    </h4>
                </div>
                {!isNotStarted && (
                    <div className={`text-2xl font-bold tracking-tight ${colorClass}`}>
                        {topic.accuracy}%
                    </div>
                )}
            </div>

            <div className="mt-auto">
                <div className="flex justify-between items-center mb-2.5">
                    <div className="text-xs font-medium text-neutral-400">
                        {isNotStarted ? 'No attempts yet' : `${topic.correct} of ${topic.total} correct`}
                    </div>
                </div>

                {/* Thin, minimalist progress bar */}
                <div className={`w-full h-1.5 rounded-full overflow-hidden ${progressBg}`}>
                    <div
                        className={`h-full rounded-full transition-all duration-1000 ease-out ${progressFill}`}
                        style={{ width: `${Math.max(topic.accuracy, isNotStarted ? 0 : 2)}%` }}
                    />
                </div>

                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-neutral-400">
                    {topic.avg !== null && <span>Avg {(topic.avg / 1000).toFixed(1)}s</span>}
                    <span>{topic.available} practice questions</span>
                </div>
                {topic.available > 0 && topic.pattern && <div className="mt-5">
                    <Link
                        href={'/problems?subject=' + topic.subject + '&pattern=' + encodeURIComponent(topic.pattern)}
                        className="w-full flex items-center justify-center py-2.5 rounded-full text-sm font-medium text-[#CAC4D0] bg-[#1f1f1f] hover:bg-[#2b2b2b] hover:text-[#E6E1E5] transition-colors border border-transparent"
                    >
                        Practice Topic
                    </Link>
                </div>}
            </div>
        </div>
    );
}
