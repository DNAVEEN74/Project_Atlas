'use client';

import { trackProductEvent } from '@/lib/product-analytics';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BoltIcon, CalculateOutlinedIcon, CheckCircleOutlinedIcon, ExpandLessIcon, ExpandMoreIcon, PlayArrowIcon, PsychologyOutlinedIcon, SaveIcon, SearchIcon, TuneIcon } from '@/components/icons';
import ActiveSessions from '@/components/dashboard/ActiveSessions';
import Header from '@/components/layout/Header';
import { useAuth } from '@/contexts/AuthContext';
import { DIFFICULTY_CONFIG, MAX_SPRINT_PENALTY, MAX_SPRINT_QUESTIONS, MAX_SPRINT_SECONDS, SPRINT_DIFFICULTIES, type SprintCatalogRow, type SprintDifficulty, type SprintSubject } from '@/lib/sprint-config';
import { getPatternCode, getTopicName } from '@/lib/topicMapping';

const topicNames = {
    QUANT: ['Percentage', 'Profit & Loss', 'Simple Interest', 'Compound Interest', 'Ratio & Proportion', 'Mixtures & Alligation', 'Partnership', 'Average', 'Time & Work', 'Pipe & Cistern', 'Time Speed Distance', 'Boat & Stream', 'Number System', 'HCF & LCM', 'Simplification', 'Power Indices Surds', 'Algebra', 'Trigonometry', 'Height & Distance', 'Geometry', 'Mensuration 2D', 'Mensuration 3D', 'Coordinate Geometry', 'Data Interpretation'],
    REASONING: ['Analogy', 'Classification', 'Coding-Decoding', 'Series', 'Missing Number', 'Blood Relations', 'Direction Sense', 'Order & Ranking', 'Sitting Arrangement', 'Syllogism', 'Venn Diagram', 'Dice & Cube', 'Clock & Calendar', 'Counting Figures', 'Mirror & Water Image', 'Paper Cutting', 'Embedded Figures', 'Matrix', 'Statement & Conclusion'],
};
const fieldLabel = 'mb-3 block text-xs font-medium uppercase tracking-wide text-[#CAC4D0]';
const input = 'w-full rounded-full border border-[#1f1f1f] bg-[#0a0a0a] px-4 py-2 text-sm text-[#E6E1E5] outline-none placeholder:text-[#938F99] hover:border-[#CAC4D0] focus:border-[#E8DEF8]';

type SavedConfig = {
    name: string;
    topics: string[];
    difficulty: keyof typeof DIFFICULTY_CONFIG;
    question_count: number;
    difficulties?: SprintDifficulty[];
    years?: number[];
    duration_seconds?: number;
    penalty?: number;
};

type RecentSprint = {
    id: string; subject: SprintSubject; createdAt: string; score: number; totalQuestions: number; accuracy: number; timeTaken: number; completed: boolean; expired: boolean;
};

function toggle<T>(values: T[], value: T): T[] {
    return values.includes(value) ? values.filter(item => item !== value) : [...values, value];
}

function SprintSetup() {
    const params = useSearchParams();
    const router = useRouter();
    const { user, loading } = useAuth();
    const initialDifficulty = params.get('difficulty') as SprintDifficulty | null;
    const [subject, setSubject] = useState<SprintSubject>(params.get('subject') === 'REASONING' ? 'REASONING' : 'QUANT');
    const [topics, setTopics] = useState((params.get('topics') ?? '').split(',').filter(topic => topic && topic.toUpperCase() !== 'ALL').map(getPatternCode));
    const [difficulties, setDifficulties] = useState<SprintDifficulty[]>(initialDifficulty && SPRINT_DIFFICULTIES.includes(initialDifficulty) ? [initialDifficulty] : [...SPRINT_DIFFICULTIES]);
    const [years, setYears] = useState<number[]>([]);
    const [questionCount, setQuestionCount] = useState(params.get('count') ?? '10');
    const [duration, setDuration] = useState('');
    const [penaltyEnabled, setPenaltyEnabled] = useState(false);
    const [penalty, setPenalty] = useState('0.5');
    const [catalog, setCatalog] = useState<{ subject: SprintSubject; rows: SprintCatalogRow[] }>();
    const [catalogError, setCatalogError] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [recent, setRecent] = useState<RecentSprint[]>([]);
    const [saved, setSaved] = useState<SavedConfig[]>([]);
    const [saveName, setSaveName] = useState('');
    const [showSaveModal, setShowSaveModal] = useState(false);
    const [saveError, setSaveError] = useState('');
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [showAllTopics, setShowAllTopics] = useState(true);
    const availableRows = catalog?.subject === subject ? catalog.rows : undefined;
    const rows = availableRows ?? [];
    const counts = new Map<string, number>();
    const allTopics = new Set<string>();
    const topicPatterns = new Map<string, Set<string>>();
    for (const row of rows) {
        const code = getPatternCode(row.pattern);
        allTopics.add(code);
        const patterns = topicPatterns.get(code) ?? new Set<string>();
        patterns.add(row.pattern);
        topicPatterns.set(code, patterns);
        if ((years.length === 0 || years.includes(row.year)) && difficulties.includes(row.difficulty)) {
            counts.set(code, (counts.get(code) ?? 0) + row.count);
        }
    }
    const topicLabels = new Map(topicNames[subject].map(name => [getPatternCode(name), name]));
    for (const code of [...allTopics].sort((a, b) => getTopicName(a).localeCompare(getTopicName(b)))) {
        if (!topicLabels.has(code)) topicLabels.set(code, getTopicName(code));
    }
    const search = searchTerm.trim().toLowerCase();
    const topicOptions = [['ALL', 'All'], ...topicLabels].filter(([, label]) => label.toLowerCase().includes(search));
    const visibleTopics = showAllTopics || search ? topicOptions : topicOptions.slice(0, 16);
    const availableYears = [...new Set(rows.map(row => row.year).filter(Number.isInteger))].sort((a, b) => b - a);
    const matching = [...counts].reduce((total, [code, count]) => total + (topics.length === 0 || topics.includes(code) ? count : 0), 0);
    const suggested = Number(questionCount) * DIFFICULTY_CONFIG[difficulties.length === 1 ? difficulties[0] : 'MIXED'].timePerQ;
    const seconds = duration === '' ? suggested : Number(duration);
    const numericCount = Number(questionCount);
    const penaltyValue = penaltyEnabled ? Number(penalty) : 0;
    const countIsValid = Number.isInteger(numericCount) && numericCount >= 1 && numericCount <= MAX_SPRINT_QUESTIONS;
    const durationIsValid = Number.isInteger(seconds) && seconds >= 1 && seconds <= MAX_SPRINT_SECONDS;
    const penaltyIsValid = !penaltyEnabled || (penaltyValue > 0 && penaltyValue <= MAX_SPRINT_PENALTY);
    const valid = !!availableRows && countIsValid && numericCount <= matching && durationIsValid && penaltyIsValid && difficulties.length > 0;
    const isQuant = subject === 'QUANT';
    const accent = isQuant ? 'border-[#594100] bg-[#594100] text-[#FFB951]' : 'border-[#332D41] bg-[#332D41] text-[#D0BCFF]';
    const primary = isQuant ? 'bg-[#FFB951] hover:bg-[#FFB951]/90' : 'bg-[#D0BCFF] hover:bg-[#D0BCFF]/90';
    const chip = (selected: boolean) => `rounded-full border text-sm font-medium transition-all ${selected ? accent : 'border-[#1f1f1f] bg-[#0a0a0a] text-[#CAC4D0] hover:border-[#CAC4D0] hover:bg-[#1f1f1f]'}`;

    useEffect(() => {
        const request = new AbortController();
        fetch(`/api/sprint?subject=${subject}`, { signal: request.signal })
            .then(async response => {
                if (!response.ok) throw new Error('Could not load the question bank.');
                setCatalog({ subject, rows: (await response.json()).rows });
            })
            .catch(() => { if (!request.signal.aborted) setCatalogError('Could not load the question bank. Reload the page to try again.'); });
        return () => request.abort();
    }, [subject]);

    useEffect(() => {
        if (!user) return;
        const request = new AbortController();
        fetch(`/api/sprint/configs?subject=${subject}`, { signal: request.signal })
            .then(response => response.ok ? response.json() : null)
            .then(data => { if (data && !request.signal.aborted) setSaved(data.configs); })
            .catch(() => {});
        return () => request.abort();
    }, [user, subject]);

    useEffect(() => {
        if (!user) return;
        const request = new AbortController();
        fetch('/api/sprint/history?limit=3', { signal: request.signal })
            .then(response => response.ok ? response.json() : null)
            .then(data => { if (data && !request.signal.aborted) setRecent(data.sessions); })
            .catch(() => {});
        return () => request.abort();
    }, [user]);

    function changeSubject(next: SprintSubject) {
        if (next === subject) return;
        setSubject(next);
        setTopics([]);
        setYears([]);
        setSaved([]);
        setSearchTerm('');
        setCatalogError('');
        setError('');
    }

    async function start() {
        if (!valid || busy || loading) return;
        if (!user) {
            router.push('/login?redirect=%2Fsprint');
            return;
        }
        setBusy(true);
        setError('');
        try {
            const response = await fetch('/api/sprint', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ subject, topics: topics.flatMap(code => [...(topicPatterns.get(code) ?? [code])]), years, difficulties, questionCount: numericCount, timeLimitSeconds: seconds, penalty: penaltyValue }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Could not start sprint.');
            trackProductEvent('Sprint Started');
            router.push(`/sprint/${data.sessionId}`);
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Could not start sprint.');
            setBusy(false);
        }
    }

    function loadConfig(config: SavedConfig) {
        setTopics(config.topics.filter(topic => topic.toUpperCase() !== 'ALL').map(getPatternCode));
        setYears(config.years ?? []);
        setDifficulties(config.difficulties?.length ? config.difficulties : config.difficulty === 'MIXED' ? [...SPRINT_DIFFICULTIES] : [config.difficulty]);
        setQuestionCount(String(config.question_count));
        setDuration(config.duration_seconds ? String(config.duration_seconds) : '');
        setPenaltyEnabled(Boolean(config.penalty));
        setPenalty(String(config.penalty || 0.5));
        setError('');
        void fetch('/api/sprint/configs', {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: config.name, subject }),
        }).catch(() => {});
    }

    async function saveConfig() {
        if (!saveName.trim() || !valid || saving) return;
        setSaving(true);
        setSaveError('');
        try {
            const response = await fetch('/api/sprint/configs', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: saveName.trim(), subject, topics, years, difficulties, difficulty: difficulties.length === 1 ? difficulties[0] : 'MIXED', question_count: numericCount, duration_seconds: seconds, penalty: penaltyValue }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Could not save preset.');
            setSaved(current => [...current, data.config]);
            setSaveName('');
            setShowSaveModal(false);
        } catch (reason) {
            setSaveError(reason instanceof Error ? reason.message : 'Could not save preset.');
        } finally {
            setSaving(false);
        }
    }

    async function deleteConfig(name: string) {
        if (!window.confirm(`Delete configuration "${name}"?`)) return;
        setError('');
        try {
            const query = new URLSearchParams({ name, subject });
            const response = await fetch(`/api/sprint/configs?${query}`, { method: 'DELETE' });
            if (!response.ok) throw new Error('Could not delete preset.');
            setSaved(current => current.filter(config => config.name !== name));
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Could not delete preset.');
        }
    }

    const startLabel = busy ? 'Starting…' : user ? 'Start Sprint' : 'Sign in to start';
    const startContent = <>
        <PlayArrowIcon sx={{ fontSize: '1.5rem' }} />
        {startLabel}
    </>;
    const canStart = valid && !busy && !loading;
    const closeSaveModal = () => {
        setShowSaveModal(false);
        setSaveName('');
        setSaveError('');
    };

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 font-sans selection:bg-amber-500/30">
            <Header activePage="sprint" />
            <main className="w-full px-6 lg:px-12 py-8">
                <ActiveSessions />
                <div className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                        <h1 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-neutral-400 flex items-center gap-3">
                            <BoltIcon className="text-amber-500 w-7 h-7" />
                            Sprint Mode
                        </h1>
                        <p className="text-[#938F99] text-sm mt-1 max-w-lg">High-intensity practice sessions to build speed and accuracy.</p>
                    </div>
                    <div className="w-full md:w-auto mt-4 md:mt-0">
                        <div className="flex p-1 bg-[#141414] rounded-full border border-[#1f1f1f]" role="group" aria-label="Subject">
                            {([
                                ['QUANT', 'Quantitative', CalculateOutlinedIcon, 'bg-[#594100] text-[#FFB951]'],
                                ['REASONING', 'Reasoning', PsychologyOutlinedIcon, 'bg-[#332D41] text-[#D0BCFF]'],
                            ] as const).map(([option, label, Icon, color]) => (
                                <button key={option} type="button" aria-pressed={subject === option} onClick={() => changeSubject(option)}
                                    className={`flex-1 md:flex-none flex items-center justify-center gap-2 px-2 sm:px-8 py-3 rounded-full text-sm font-medium transition-all ${subject === option ? `${color} shadow-sm` : 'text-[#CAC4D0] hover:text-[#E6E1E5] hover:bg-[#1f1f1f]'}`}>
                                    <Icon sx={{ fontSize: '1.2rem' }} /> {label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="flex flex-col xl:grid xl:grid-cols-[1fr_380px] gap-8">
                    <div className="min-w-0 space-y-8 order-2 xl:order-1">
                        <section aria-labelledby="sprint-topics">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
                                <h2 id="sprint-topics" className="text-sm font-medium text-[#CAC4D0] uppercase tracking-wider">Select Topics to Practice</h2>
                                <div className="flex flex-wrap items-center gap-3">
                                    <div className="relative">
                                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[#CAC4D0] pointer-events-none">
                                            <SearchIcon sx={{ fontSize: '1rem' }} />
                                        </div>
                                        <input type="search" placeholder="Search topics..." aria-label="Search sprint topics"
                                            value={searchTerm} onChange={event => setSearchTerm(event.target.value)}
                                            className="w-full md:w-48 bg-[#0a0a0a] border border-[#1f1f1f] rounded-full pl-10 pr-8 py-2 text-sm text-[#E6E1E5] placeholder-[#938F99] outline-none hover:border-[#CAC4D0] focus:border-[#E8DEF8] transition-colors [&::-webkit-search-cancel-button]:hidden" />
                                        {searchTerm && <button type="button" aria-label="Clear topic search" onClick={() => setSearchTerm('')}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#CAC4D0] hover:text-[#E6E1E5]">✕</button>}
                                    </div>
                                    {topics.length > 0 && <button type="button" onClick={() => setTopics([])}
                                        className="text-xs font-bold text-rose-500 hover:text-rose-400 transition-colors flex items-center gap-1 whitespace-nowrap">✕ Clear Selection</button>}
                                </div>
                            </div>

                            <div className="bg-[#141414] rounded-[24px] border border-[#1f1f1f] p-6 min-h-[200px]">
                                <div className="flex flex-wrap gap-2">
                                    {visibleTopics.map(([code, label]) => {
                                        const selected = code === 'ALL' ? topics.length === 0 : topics.includes(code);
                                        const count = counts.get(code) ?? 0;
                                        return (
                                            <button key={code} type="button" aria-pressed={selected}
                                                onClick={() => setTopics(current => code === 'ALL' ? [] : toggle(current, code))}
                                                className={`flex items-center gap-2 px-4 py-2 ${chip(selected)}`}>
                                                {label}
                                                {selected && <CheckCircleOutlinedIcon sx={{ fontSize: '1rem' }} />}
                                                {count > 0 && <span title={`${count} questions available`}
                                                    className={`text-xs font-medium px-2 py-0.5 rounded-full ${selected ? 'bg-black/20 text-current' : 'bg-[#1f1f1f] text-[#938F99]'}`}>{count}</span>}
                                            </button>
                                        );
                                    })}
                                    {topicOptions.length > 16 && !search && <button type="button" onClick={() => setShowAllTopics(current => !current)}
                                        className={`px-3 py-1.5 text-sm font-medium flex items-center gap-1 transition-colors ${isQuant ? 'text-amber-500 hover:text-amber-400' : 'text-violet-500 hover:text-violet-400'}`}>
                                        {showAllTopics ? <>Show Less <ExpandLessIcon sx={{ fontSize: '1rem' }} /></> : <>Show All ({topicOptions.length}) <ExpandMoreIcon sx={{ fontSize: '1rem' }} /></>}
                                    </button>}
                                </div>
                                {!visibleTopics.length && <p className="py-10 text-center text-sm text-[#938F99]">No topics match your search.</p>}
                                {catalogError && <p role="alert" className="mt-4 text-sm text-rose-400">{catalogError}</p>}
                            </div>
                        </section>

                        <section className="pt-6 mt-6 border-t border-[#1f1f1f]" aria-labelledby="recent-sprints">
                            <div className="flex items-center justify-between gap-3 mb-5">
                                <h2 id="recent-sprints" className="text-sm font-medium text-[#CAC4D0] uppercase tracking-wider">Recent Sprint History</h2>
                                <Link href="/sprint/history" className="text-xs font-medium text-[#E6E1E5] hover:text-white transition-colors hover:underline">View All Submissions</Link>
                            </div>
                            <div className="bg-[#141414] rounded-[24px] border border-[#1f1f1f] overflow-hidden">
                                {user && recent.length > 0 ? <div className="divide-y divide-[#1f1f1f]">
                                    {recent.map(session => {
                                        const reviewHref = `/sprint/${session.id}/${session.completed ? 'review' : 'summary'}`;
                                        const elapsed = Math.round(session.timeTaken / 1000);
                                        return <div key={session.id} className="p-5 flex flex-wrap md:grid md:grid-cols-12 gap-4 items-center justify-between hover:bg-[#1f1f1f]/50 transition-colors">
                                            <div className="w-full md:w-auto md:col-span-4 flex justify-between items-center md:block">
                                                <div>
                                                    <p className="text-sm font-medium text-[#E6E1E5]">{new Date(session.createdAt).toLocaleDateString('en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                                                    <div className="flex items-center gap-2 mt-1.5">
                                                        <span className={`px-2.5 py-1 text-[10px] font-medium rounded-full ${session.subject === 'QUANT' ? 'bg-[#594100] text-[#FFB951]' : 'bg-[#332D41] text-[#D0BCFF]'}`}>{session.subject === 'QUANT' ? 'Quant' : 'Reasoning'}</span>
                                                        <span className="text-[10px] text-[#938F99] font-medium">#{session.id.slice(-4).toUpperCase()}</span>
                                                        {session.expired && <span className="text-[10px] text-[#938F99]">Time expired</span>}
                                                    </div>
                                                </div>
                                                <Link href={reviewHref} className="md:hidden px-4 py-2 text-xs font-medium text-[#E6E1E5] bg-[#36343B] hover:bg-[#4A4458] rounded-full transition-all">Review</Link>
                                            </div>
                                            <div className="col-span-2 hidden sm:block">
                                                <p className="text-[10px] text-[#938F99] mb-0.5 uppercase tracking-wide">Score</p>
                                                <span className="text-sm font-bold text-[#E6E1E5]">{session.score}</span><span className="text-[10px] text-[#CAC4D0]">/{session.totalQuestions}</span>
                                            </div>
                                            <div className="col-span-2 hidden sm:block">
                                                <p className="text-[10px] text-[#938F99] mb-0.5 uppercase tracking-wide">Accuracy</p>
                                                <p className={`text-sm font-bold ${session.accuracy >= 70 ? 'text-[#6DD58C]' : session.accuracy >= 40 ? 'text-[#FFB951]' : 'text-[#FFB4AB]'}`}>{session.accuracy}%</p>
                                            </div>
                                            <div className="col-span-2 hidden md:block">
                                                <p className="text-[10px] text-[#938F99] mb-0.5 uppercase tracking-wide">Time</p>
                                                <p className="text-sm font-mono text-[#CAC4D0]">{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}</p>
                                            </div>
                                            <div className="col-span-2 hidden md:flex justify-end">
                                                <Link href={reviewHref} className="px-4 py-2 text-xs font-medium text-[#E6E1E5] bg-[#36343B] hover:bg-[#4A4458] rounded-full transition-all">Review</Link>
                                            </div>
                                        </div>;
                                    })}
                                </div> : <p className="p-8 text-center text-sm text-[#938F99]">No recent sprints found. Start your first sprint!</p>}
                            </div>
                        </section>
                    </div>

                    <section className="order-1 xl:order-2" aria-labelledby="sprint-configuration">
                        <div className="bg-[#141414] border border-[#1f1f1f] rounded-[24px] p-6 xl:sticky xl:top-24">
                            <div className="flex items-center gap-2 mb-5 text-[#E6E1E5]">
                                <TuneIcon sx={{ fontSize: '1.2rem' }} className="text-[#CAC4D0]" />
                                <h2 id="sprint-configuration" className="text-sm font-medium uppercase tracking-wider">Configuration</h2>
                            </div>

                            <fieldset className="mb-6">
                                <legend className={fieldLabel}>Number of Questions</legend>
                                <div className="grid grid-cols-4 gap-2">
                                    {[5, 10, 15, 20].map(count => <button key={count} type="button" aria-pressed={numericCount === count}
                                        onClick={() => setQuestionCount(String(count))} className={`py-2 ${chip(numericCount === count)}`}>{count}</button>)}
                                </div>
                            </fieldset>

                            <fieldset className="mb-6">
                                <legend className={fieldLabel}>Difficulty Level</legend>
                                <div className="grid grid-cols-4 gap-2">
                                    {([...SPRINT_DIFFICULTIES, 'MIXED'] as const).map(level => {
                                        const selected = level === 'MIXED' ? difficulties.length === SPRINT_DIFFICULTIES.length
                                            : difficulties.length < SPRINT_DIFFICULTIES.length && difficulties.includes(level);
                                        return <button key={level} type="button" aria-pressed={selected} className={`py-2 flex flex-col items-center justify-center ${chip(selected)}`}
                                            onClick={() => setDifficulties(current => level === 'MIXED' || (current.length === 1 && current[0] === level)
                                                ? [...SPRINT_DIFFICULTIES] : current.length === SPRINT_DIFFICULTIES.length ? [level] : toggle(current, level))}>
                                            <span className="text-xs font-medium">{DIFFICULTY_CONFIG[level].label}</span>
                                            <span className={`text-[10px] ${selected ? 'opacity-70' : 'text-[#938F99]'}`}>{DIFFICULTY_CONFIG[level].timePerQ}s</span>
                                        </button>;
                                    })}
                                </div>
                            </fieldset>

                            <div className="bg-[#0a0a0a] rounded-[16px] border border-[#1f1f1f] p-4 mb-4">
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[#CAC4D0] text-sm">{duration ? 'Time Limit' : 'Est. Duration'}</span>
                                    <span className="text-[#E6E1E5] font-mono font-medium">{Math.floor(seconds / 60) || 0}m {seconds % 60 || 0}s</span>
                                </div>
                                <div className="text-xs text-[#938F99] text-right">({numericCount || 0} questions × {numericCount > 0 ? Math.round(seconds / numericCount) : 0}s)</div>
                                <div className="mt-3 pt-3 border-t border-[#1f1f1f] text-[11px] text-[#CAC4D0] italic">💡 Tip: Accuracy matters more than speed!</div>
                            </div>

                            <details className="mb-6 rounded-[16px] border border-[#1f1f1f] bg-[#0a0a0a] group">
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm text-[#CAC4D0] [&::-webkit-details-marker]:hidden">
                                    Advanced settings
                                    <ExpandMoreIcon className="group-open:rotate-180" sx={{ fontSize: '1rem' }} />
                                </summary>
                                <div className="space-y-4 border-t border-[#1f1f1f] p-4">
                                    <div className="grid grid-cols-2 gap-2">
                                        <label className="space-y-2 text-xs text-[#CAC4D0]"><span>Question count</span><input className={input} type="number" min={1} max={MAX_SPRINT_QUESTIONS} value={questionCount} aria-invalid={!countIsValid} onChange={event => setQuestionCount(event.target.value)} /></label>
                                        <label className="space-y-2 text-xs text-[#CAC4D0]"><span>Time limit (seconds)</span><input className={input} type="number" min={1} max={MAX_SPRINT_SECONDS} placeholder={String(suggested || '')} value={duration} aria-invalid={!durationIsValid} onChange={event => setDuration(event.target.value)} /></label>
                                    </div>
                                    {!countIsValid && <p className="text-xs text-rose-400">Enter a whole number from 1 to {MAX_SPRINT_QUESTIONS}.</p>}
                                    {!durationIsValid && <p className="text-xs text-rose-400">Enter a whole number from 1 to {MAX_SPRINT_SECONDS} seconds.</p>}
                                    {availableYears.length > 0 && <fieldset>
                                        <legend className={fieldLabel}>Exam years</legend>
                                        <div className="flex flex-wrap gap-2">
                                            <button type="button" aria-pressed={!years.length} className={`px-3 py-1.5 ${chip(!years.length)}`} onClick={() => setYears([])}>All years</button>
                                            {availableYears.map(year => <button key={year} type="button" aria-pressed={years.includes(year)} className={`px-3 py-1.5 ${chip(years.includes(year))}`} onClick={() => setYears(current => toggle(current, year))}>{year}</button>)}
                                        </div>
                                    </fieldset>}
                                    <div className="space-y-2">
                                        <label className="flex items-center gap-2 text-sm text-[#CAC4D0]"><input type="checkbox" className={`h-4 w-4 ${isQuant ? 'accent-amber-500' : 'accent-violet-500'}`} checked={penaltyEnabled} onChange={event => setPenaltyEnabled(event.target.checked)} /> Negative marking</label>
                                        {penaltyEnabled && <label className="block space-y-2 text-xs text-[#CAC4D0]"><span>Marks deducted per incorrect answer</span><input className={input} type="number" min={0.01} max={MAX_SPRINT_PENALTY} step={0.01} value={penalty} aria-invalid={!penaltyIsValid} onChange={event => setPenalty(event.target.value)} /></label>}
                                        {!penaltyIsValid && <p className="text-xs text-rose-400">Enter a penalty greater than zero and up to {MAX_SPRINT_PENALTY} marks.</p>}
                                        <p className="text-xs text-[#938F99]">Each correct answer earns 2 marks.</p>
                                    </div>
                                </div>
                            </details>

                            {user && <div className="mb-6 space-y-3">
                                {saved.length > 0 && <div>
                                    <h3 className={fieldLabel}>Load Saved Preset</h3>
                                    <div className="space-y-2 max-h-40 overflow-y-auto pr-2 custom-scrollbar">
                                        {saved.map(config => <div key={config.name} className="flex items-center gap-2 bg-[#0a0a0a] p-2 rounded-2xl border border-[#1f1f1f] hover:border-[#2b2b2b] transition-colors">
                                            <button type="button" onClick={() => loadConfig(config)} className="flex-1 text-left text-xs text-neutral-300 hover:text-white transition-colors">
                                                <div className="font-medium">{config.name}</div>
                                                <div className="text-[10px] text-neutral-500">{subject} • {config.difficulty} • {config.question_count}Q • {config.topics.length && !config.topics.includes('ALL') ? `${config.topics.length} topics` : 'All topics'}</div>
                                            </button>
                                            <button type="button" onClick={() => void deleteConfig(config.name)} className="text-rose-500 hover:text-rose-400 transition-colors p-1" aria-label={`Delete ${config.name}`}>✕</button>
                                        </div>)}
                                    </div>
                                </div>}
                                <button type="button" onClick={() => setShowSaveModal(true)} disabled={!valid || saved.length >= 5}
                                    className="w-full text-xs font-bold uppercase tracking-wider px-4 py-2.5 rounded-full transition-all border flex items-center justify-center gap-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white border-neutral-700 disabled:opacity-50 disabled:cursor-not-allowed">
                                    <SaveIcon sx={{ fontSize: '1.1rem' }} />
                                    {saved.length >= 5 ? 'Max Presets Reached (5/5)' : `Save as Preset (${saved.length}/5)`}
                                </button>
                            </div>}

                            {error && <p role="alert" className="mb-4 p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-xl text-center">{error}</p>}
                            <button type="button" onClick={() => void start()} disabled={!canStart}
                                className={`w-full py-4 rounded-[20px] font-bold text-lg transition-all shadow-sm flex items-center justify-center gap-2 ${canStart ? `${primary} text-[#1D192B]` : 'bg-[#141414] text-[#938F99] border border-[#1f1f1f] cursor-not-allowed'}`}>
                                {startContent}
                            </button>
                            <div className={`text-center mt-3 text-xs font-medium flex items-center justify-center gap-1 ${valid ? 'text-emerald-500' : 'text-amber-500'}`} aria-live="polite">
                                {valid && <CheckCircleOutlinedIcon sx={{ fontSize: '0.9rem' }} />}
                                {availableRows ? `${matching} matching questions${numericCount > matching ? ' · Lower the count or broaden filters' : ''}` : 'Waiting for question bank'}
                            </div>
                        </div>
                    </section>
                </div>
            </main>

            <div className="xl:hidden fixed bottom-0 left-0 right-0 p-4 bg-[#0a0a0a]/90 backdrop-blur-md border-t border-[#1f1f1f] z-40">
                <button type="button" onClick={() => void start()} disabled={!canStart}
                    className={`w-full py-4 text-[#1D192B] font-medium rounded-full shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${primary}`}>
                    {startContent}
                </button>
            </div>
            <div className="h-24 xl:hidden" />

            {showSaveModal && <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                <form role="dialog" aria-modal="true" aria-labelledby="save-sprint-title"
                    onSubmit={event => { event.preventDefault(); void saveConfig(); }}
                    onKeyDown={event => { if (event.key === 'Escape') closeSaveModal(); }}
                    className="bg-[#141414] border border-[#1f1f1f] rounded-[24px] p-6 max-w-md w-full shadow-2xl">
                    <h2 id="save-sprint-title" className="text-lg font-medium tracking-tight text-[#E6E1E5] mb-5">Save Sprint Configuration</h2>
                    <label className="block mb-5 text-xs text-[#CAC4D0] font-medium">
                        <span className="block mb-2">Configuration Name</span>
                        <input autoFocus value={saveName} onChange={event => setSaveName(event.target.value)} maxLength={60} placeholder="e.g., My Daily Practice" className={`${input} py-3`} />
                    </label>
                    <dl className="mb-5 p-4 bg-[#0a0a0a] rounded-[16px] border border-[#1f1f1f] text-xs space-y-2">
                        {[
                            ['Subject', subject],
                            ['Difficulty', difficulties.map(level => DIFFICULTY_CONFIG[level].label).join(', ')],
                            ['Questions', numericCount],
                            ['Topics', topics.length || 'All'],
                        ].map(([label, value]) => <div key={label} className="flex justify-between"><dt className="text-[#938F99]">{label}</dt><dd className="font-medium text-[#E6E1E5]">{value}</dd></div>)}
                    </dl>
                    {saveError && <p role="alert" className="mb-5 p-3 bg-rose-900/30 border border-rose-500/30 text-[#FFB4AB] text-xs rounded-[16px] text-center">{saveError}</p>}
                    <div className="flex gap-3">
                        <button type="button" onClick={closeSaveModal} className="flex-1 px-4 py-3 bg-[#0a0a0a] hover:bg-[#1f1f1f] border border-[#1f1f1f] text-[#CAC4D0] hover:text-[#E6E1E5] rounded-full text-sm font-medium transition-colors">Cancel</button>
                        <button type="submit" disabled={!saveName.trim() || saving} className={`flex-1 px-4 py-3 rounded-full text-sm font-medium transition-all text-[#1D192B] disabled:opacity-50 ${primary}`}>{saving ? 'Saving…' : 'Save Configuration'}</button>
                    </div>
                </form>
            </div>}
        </div>
    );
}

export default function SprintPage() {
    return <Suspense fallback={<div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center"><p className="text-neutral-500">Loading Sprint Mode…</p></div>}><SprintSetup /></Suspense>;
}
