'use client';

import { trackProductEvent } from '@/lib/product-analytics';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bolt, History, Play } from 'lucide-react';
import ActiveSessions from '@/components/dashboard/ActiveSessions';
import Header from '@/components/layout/Header';
import { useAuth } from '@/contexts/AuthContext';
import { DIFFICULTY_CONFIG, MAX_SPRINT_PENALTY, MAX_SPRINT_QUESTIONS, MAX_SPRINT_SECONDS, SPRINT_DIFFICULTIES, type SprintCatalogRow, type SprintDifficulty, type SprintSubject } from '@/lib/sprint-config';
import { getPatternCode, getTopicName } from '@/lib/topicMapping';

const groups = [
    { title: 'Arithmetic', codes: 'percentage profit_loss simple_interest compound_interest ratio_proportion mixture_alligation partnership average'.split(' ') },
    { title: 'Algebra & number system', codes: 'number_system hcf_lcm simplification power_indices algebra'.split(' ') },
    { title: 'Geometry & mensuration', codes: 'geometry coordinate_geometry trigonometry height_distance mensuration_2d mensuration_3d'.split(' ') },
    { title: 'Time, work & motion', codes: 'time_work pipes_cistern speed_distance_time boat_stream'.split(' ') },
    { title: 'Data interpretation', codes: ['data_interpretation', 'statistics'] },
];
const card = 'rounded-3xl border border-white/10 bg-[#141414] p-4 sm:p-6';
const input = 'min-h-11 w-full rounded-xl border border-white/15 bg-[#0a0a0a] px-3 text-sm text-white';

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
    id: string; subject: SprintSubject; topics: string[]; difficulty: string; score: number; totalQuestions: number; expired: boolean;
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
    const knownCodes = new Set(groups.flatMap(group => group.codes));
    const availableTopics = [...allTopics].sort((a, b) => getTopicName(a).localeCompare(getTopicName(b)));
    const topicGroups = subject === 'QUANT'
        ? [...groups.map(group => ({ ...group, codes: group.codes.filter(code => allTopics.has(code)) })), { title: 'Other topics', codes: availableTopics.filter(code => !knownCodes.has(code)) }]
        : [{ title: 'Reasoning topics', codes: availableTopics }];
    const availableYears = [...new Set(rows.map(row => row.year).filter(Number.isInteger))].sort((a, b) => b - a);
    const matching = [...counts].reduce((total, [code, count]) => total + (topics.length === 0 || topics.includes(code) ? count : 0), 0);
    const suggested = Number(questionCount) * DIFFICULTY_CONFIG[difficulties.length === 1 ? difficulties[0] : 'MIXED'].timePerQ;
    const seconds = duration === '' ? suggested : Number(duration);
    const numericCount = Number(questionCount);
    const penaltyValue = penaltyEnabled ? Number(penalty) : 0;
    const valid = !!availableRows && numericCount >= 1 && numericCount <= Math.min(matching, MAX_SPRINT_QUESTIONS)
        && Number.isInteger(numericCount) && Number.isInteger(seconds) && seconds >= 1 && seconds <= MAX_SPRINT_SECONDS
        && difficulties.length > 0 && (!penaltyEnabled || (penaltyValue > 0 && penaltyValue <= MAX_SPRINT_PENALTY));
    const accent = subject === 'QUANT' ? 'border-amber-500/50 bg-amber-500/15 text-amber-200' : 'border-violet-400/50 bg-violet-500/15 text-violet-200';
    const chip = (on: boolean) => `min-h-10 rounded-full border px-3 text-sm font-medium ${on ? accent : 'border-white/15 text-neutral-300 hover:bg-white/10'}`;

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
        setCatalogError('');
        setError('');
    }

    async function start(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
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
    }

    async function saveConfig() {
        if (!saveName.trim() || !valid || busy) return;
        setError('');
        try {
            const response = await fetch('/api/sprint/configs', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: saveName.trim(), subject, topics, years, difficulties, difficulty: difficulties.length === 1 ? difficulties[0] : 'MIXED', question_count: numericCount, duration_seconds: seconds, penalty: penaltyValue }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Could not save preset.');
            setSaved(current => [...current, data.config]);
            setSaveName('');
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Could not save preset.');
        }
    }

    async function deleteConfig(name: string) {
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

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200">
            <Header activePage="sprint" />
            <main className="mx-auto max-w-7xl px-4 pb-28 pt-8 sm:px-6 lg:pb-12">
                <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="flex items-center gap-2 text-3xl font-bold text-white"><Bolt className="h-7 w-7 fill-amber-500 text-amber-500" /> Sprint Mode</h1>
                        <p className="mt-2 text-sm text-neutral-400">Timed practice with English SSC CGL questions.</p>
                    </div>
                    <Link href="/sprint/history" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-neutral-300 hover:text-white"><History className="h-4 w-4" /> Sprint History</Link>
                </div>
                <ActiveSessions />
                <form onSubmit={start} className="grid items-start gap-5 lg:grid-cols-[1fr_350px]">
                    <div className="min-w-0 space-y-5">
                        <section className={card}>
                            <h2 className="mb-3 font-bold text-white">Subject</h2>
                            <div className="flex flex-wrap gap-2">
                                <button type="button" aria-pressed={subject === 'QUANT'} className={chip(subject === 'QUANT')} onClick={() => changeSubject('QUANT')}>Quantitative Aptitude</button>
                                <button type="button" aria-pressed={subject === 'REASONING'} className={chip(subject === 'REASONING')} onClick={() => changeSubject('REASONING')}>Reasoning</button>
                            </div>
                        </section>
                        <section className={card}>
                            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                                <h2 className="font-bold text-white">Topics</h2>
                                <button type="button" aria-pressed={topics.length === 0} className={chip(!topics.length)} onClick={() => setTopics([])}>All topics</button>
                            </div>
                            {catalogError && <p role="alert" className="text-sm text-red-300">{catalogError}</p>}
                            {!availableRows && !catalogError && <p role="status" className="text-sm text-neutral-400">Loading topics…</p>}
                            {availableRows && !allTopics.size && <p className="text-sm text-neutral-400">No questions are available for this subject.</p>}
                            <div className="space-y-4">
                                {topicGroups.filter(group => group.codes.length > 0).map(group => (
                                    <div key={group.title}>
                                        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-400">{group.title}</h3>
                                        <div className="flex flex-wrap gap-2">
                                            {group.codes.map(code => (
                                                <button key={code} type="button" aria-pressed={topics.includes(code)} className={chip(topics.includes(code))} onClick={() => setTopics(current => toggle(current, code))}>
                                                    {getTopicName(code)} <span className="ml-1 text-xs opacity-75">{counts.get(code) ?? 0}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                        {availableYears.length > 0 && <section className={card}>
                            <h2 className="mb-3 font-bold text-white">Exam years</h2>
                            <div className="flex flex-wrap gap-2">
                                <button type="button" aria-pressed={!years.length} className={chip(!years.length)} onClick={() => setYears([])}>All years</button>
                                {availableYears.map(year => <button key={year} type="button" aria-pressed={years.includes(year)} className={chip(years.includes(year))} onClick={() => setYears(current => toggle(current, year))}>{year}</button>)}
                            </div>
                        </section>}
                    </div>
                    <section className={`${card} space-y-5 lg:sticky lg:top-24`}>
                        <h2 className="font-bold text-white">Sprint settings</h2>
                        <fieldset>
                            <legend className="mb-2 text-sm font-medium">Difficulty</legend>
                            <div className="flex flex-wrap gap-2">
                                <button type="button" aria-pressed={difficulties.length === 3} className={chip(difficulties.length === 3)} onClick={() => setDifficulties([...SPRINT_DIFFICULTIES])}>Mixed</button>
                                {SPRINT_DIFFICULTIES.map(level => (
                                    <button type="button" key={level} aria-pressed={difficulties.length < 3 && difficulties.includes(level)} className={chip(difficulties.length < 3 && difficulties.includes(level))}
                                        onClick={() => setDifficulties(current => current.length === 3 ? [level] : current.length === 1 && current[0] === level ? [...SPRINT_DIFFICULTIES] : toggle(current, level))}>{DIFFICULTY_CONFIG[level].label}</button>
                                ))}
                            </div>
                        </fieldset>
                        <div className="grid grid-cols-2 gap-3">
                            <label className="space-y-2 text-sm font-medium"><span>Questions</span><input className={input} type="number" min={1} max={MAX_SPRINT_QUESTIONS} value={questionCount} onChange={event => setQuestionCount(event.target.value)} required /></label>
                            <label className="space-y-2 text-sm font-medium"><span>Time limit (seconds)</span><input className={input} type="number" min={1} max={MAX_SPRINT_SECONDS} placeholder={String(suggested || '')} value={duration} onChange={event => setDuration(event.target.value)} /></label>
                        </div>
                        <p className="text-xs text-neutral-400">{Math.floor(seconds / 60) || 0}m {seconds % 60 || 0}s total · {numericCount > 0 ? Math.round(seconds / numericCount) : 0}s per question</p>
                        <div className="space-y-3 border-t border-white/10 pt-4">
                            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="h-4 w-4 accent-violet-500" checked={penaltyEnabled} onChange={event => setPenaltyEnabled(event.target.checked)} /> Negative marking</label>
                            {penaltyEnabled && <label className="block space-y-2 text-sm"><span>Marks deducted per incorrect answer</span><input className={input} type="number" min={0.01} max={MAX_SPRINT_PENALTY} step={0.01} value={penalty} onChange={event => setPenalty(event.target.value)} required /></label>}
                            <p className="text-xs text-neutral-400">Each correct answer earns 2 marks.</p>
                        </div>
                        <div className="fixed inset-x-0 bottom-0 z-10 space-y-2 border-t border-white/10 bg-neutral-900 px-4 py-3 lg:static lg:border-none lg:bg-transparent lg:p-0">
                            {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
                            <p className="text-xs text-neutral-300" aria-live="polite">{availableRows ? `${matching} matching questions${numericCount > matching ? ' · lower the count or broaden filters' : ''}` : 'Waiting for question bank'}</p>
                            <button type="submit" disabled={!valid || busy || loading} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-500 disabled:opacity-50">
                                <Play className="h-4 w-4" />{busy ? 'Starting…' : user ? 'Start Sprint' : 'Sign in to start'}
                            </button>
                        </div>
                    </section>
                    {user && <section className={`${card} space-y-4 lg:col-span-2`}>
                        <h2 className="font-bold text-white">Saved presets</h2>
                        <div className="flex flex-wrap gap-2">
                            {saved.map(config => <div key={config.name} className="flex items-center gap-1 rounded-xl border border-white/10">
                                <button type="button" className="min-h-11 px-3 text-sm hover:text-white" onClick={() => loadConfig(config)}>{config.name}</button>
                                <button type="button" className="min-h-11 px-2 text-sm text-neutral-400 hover:text-red-300" aria-label={`Delete ${config.name}`} onClick={() => void deleteConfig(config.name)}>×</button>
                            </div>)}
                        </div>
                        <div className="flex max-w-sm gap-2">
                            <input className={input} placeholder="Preset name" aria-label="Preset name" maxLength={60} value={saveName} onChange={event => setSaveName(event.target.value)} />
                            <button type="button" disabled={!saveName.trim() || !valid} className={`${chip(false)} disabled:opacity-40`} onClick={() => void saveConfig()}>Save</button>
                        </div>
                    </section>}
                </form>
                {recent.length > 0 && <section className={`${card} mt-5`}>
                    <h2 className="mb-3 font-bold text-white">Recent sprints</h2>
                    {recent.map(session => <Link key={session.id} href={`/sprint/${session.id}/summary`} className="flex flex-wrap justify-between gap-2 border-t border-white/10 py-3 text-sm hover:text-white">
                        <span>{session.subject === 'QUANT' ? 'Quant' : 'Reasoning'} · {session.topics.filter(topic => topic !== 'ALL').map(getTopicName).join(', ') || 'All topics'} · {session.difficulty.toLowerCase()}</span>
                        <span>{session.score}/{session.totalQuestions}{session.expired ? ' · Time expired' : ''}</span>
                    </Link>)}
                </section>}
            </main>
        </div>
    );
}

export default function SprintPage() {
    return <Suspense fallback={<p className="p-6 text-neutral-300">Loading sprint setup…</p>}><SprintSetup /></Suspense>;
}
