'use client';

import { trackProductEvent } from '@/lib/product-analytics';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { ZoomIn, ZoomOut } from 'lucide-react';
import {
    ArrowForwardIcon, BookmarkIcon, CheckCircleOutlinedIcon, ChevronLeftIcon, ChevronRightIcon,
    CloseIcon, LightbulbIcon, RotateLeftIcon, SplitscreenIcon, TimerIcon, WarningIcon,
} from '@/components/icons';
import { AuthActionGuard } from '@/components/auth/AuthActionGuard';
import { MathText } from '@/components/ui/MathText';
import { QuestionContent } from '@/components/ui/QuestionContent';
import { ReportModal } from '@/components/ui/ReportModal';
import { SolutionContent } from '@/components/ui/SolutionContent';
import StudyTools from '@/components/StudyTools';
import { useAuth } from '@/contexts/AuthContext';
import type { PracticeAttempt, PracticeListItem, PracticeQuestion } from '@/lib/practice';
import { guestProgress, practiceFetch, saveGuestProgress } from '@/lib/practice-browser';
import { getTopicName } from '@/lib/topicMapping';
import { AskAIClarification } from './AskAIClarification';

type Navigation = { previous: string | null; next: string | null; position: number | null; total: number };
type Reveal = { correctOption: string; solution: string | null; solutionToken: string };
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500';
const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-neutral-700 px-3 py-2 text-sm font-medium text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 ' + focus;
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-2 text-sm font-bold text-white shadow-lg shadow-amber-500/20 transition-all hover:from-amber-400 hover:to-orange-400 disabled:cursor-not-allowed disabled:opacity-40 ' + focus;
const solutionButton = 'inline-flex min-h-11 items-center rounded-xl border border-violet-500/50 px-3 py-2 text-sm font-bold text-violet-400 transition-colors hover:bg-violet-500/10 disabled:opacity-40 ' + focus;
const toolButton = 'inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-neutral-800/50 text-neutral-400 transition-all duration-200 hover:scale-105 hover:bg-neutral-800 hover:text-neutral-200 ' + focus;
const navButton = 'inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-neutral-800 px-2 text-neutral-400 transition-all hover:bg-neutral-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 ' + focus;
const zoomButton = 'grid h-10 w-10 place-items-center rounded-full text-white transition-colors hover:bg-neutral-700 disabled:opacity-50 ' + focus;
const keyHint = 'rounded bg-neutral-800 px-1.5 py-0.5 text-neutral-400';
const difficultyColors: Record<string, string> = {
    EASY: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400',
    MEDIUM: 'border-amber-500/30 bg-amber-500/15 text-amber-400',
    HARD: 'border-rose-500/30 bg-rose-500/15 text-rose-400',
};
const optionColors = {
    correct: 'border-emerald-500/50 bg-emerald-500/10 shadow-lg shadow-emerald-500/10',
    incorrect: 'border-rose-500/50 bg-rose-500/10 shadow-lg shadow-rose-500/10',
    picked: 'border-amber-500/50 bg-amber-500/10 shadow-lg shadow-amber-500/10 ring-2 ring-amber-500/20',
    idle: 'border-neutral-700 bg-neutral-800/50 hover:border-amber-500/40 hover:bg-amber-500/5 lg:hover:translate-x-1',
    dimmed: 'border-neutral-800 bg-neutral-900/50 opacity-50',
};
const json = { 'Content-Type': 'application/json' };
const duration = (ms: number) => Math.floor(ms / 60_000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');

export default function ProblemClient({ question }: { question: PracticeQuestion }) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user, loading: authLoading } = useAuth();
    const userId = user?.id;
    const [navigation, setNavigation] = useState<Navigation>();
    const [selected, setSelected] = useState('');
    const [attempt, setAttempt] = useState<PracticeAttempt | null>(null);
    const [restoredIdentity, setRestoredIdentity] = useState<string>();
    const [retry, setRetry] = useState(false);
    const [hint, setHint] = useState('');
    const [hintToken, setHintToken] = useState('');
    const [reveal, setReveal] = useState<Reveal>();
    const [previousSolutionToken, setPreviousSolutionToken] = useState('');
    const [pending, setPending] = useState('');
    const [error, setError] = useState('');
    const [restoreError, setRestoreError] = useState('');
    const [reportOpen, setReportOpen] = useState(false);
    const [zoom, setZoom] = useState('');
    const [zoomLevel, setZoomLevel] = useState(1);
    const [elapsed, setElapsed] = useState(0);
    const [timerVisible, setTimerVisible] = useState(false);
    const [started, setStarted] = useState<number>();
    const [clock, setClock] = useState(0);
    const [showList, setShowList] = useState(false);
    const [listPage, setListPage] = useState(1);
    const [list, setList] = useState<{ data: PracticeListItem[]; pagination: { totalPages: number } }>();
    const [listError, setListError] = useState(false);
    const [restores, setRestores] = useState(0);
    const submission = useRef<{ option: string; id: string; timeMs: number } | null>(null);
    const busy = useRef(false);
    const drawer = useRef<HTMLDialogElement>(null);
    const zoomDialog = useRef<HTMLDialogElement>(null);
    const solutionPanel = useRef<HTMLElement>(null);
    const identity = userId || 'guest';
    const ready = !authLoading && restoredIdentity === identity;
    const freshReview = searchParams.get('review') === '1';
    const study = searchParams.get('study');
    const query = new URLSearchParams(searchParams);
    if (!query.has('section')) query.set('section', question.subject);
    query.delete('page');
    query.delete('limit');
    const queryString = query.toString();
    const catalogHref = study && ['bookmarks', 'notes', 'due', 'revision', 'mistakes', 'collection'].includes(study)
        ? '/bookmarks?' + new URLSearchParams({ view: study, collection: searchParams.get('collection') || '' })
        : '/problems?' + queryString;
    const detailHref = (slug: string) => '/problems/' + slug + '?' + queryString;
    const time = elapsed + (started == null ? 0 : Math.max(0, clock - started));

    useEffect(() => {
        if (authLoading) return;
        const controller = new AbortController();
        let active = true;
        async function restore() {
            let saved;
            if (freshReview) saved = null;
            else if (userId) {
                const response = await practiceFetch<{ data: PracticeAttempt[] }>('/api/attempts?mode=practice&limit=1&questionId=' + question.id, { signal: controller.signal });
                saved = response.data[0];
            } else {
                const local = guestProgress(question.id);
                if (local !== 'skipped') saved = local;
            }
            if (active) {
                setAttempt(saved || null);
                setSelected(saved?.option_selected || '');
                setRestoredIdentity(identity);
                setRestoreError('');
            }
        }
        restore().catch(error => { if (active) setRestoreError(error.message); });
        return () => { active = false; controller.abort(); };
    }, [question.id, userId, identity, authLoading, restores, freshReview]);

    useEffect(() => {
        if (study) return;
        const controller = new AbortController();
        practiceFetch<{ data: Navigation }>('/api/questions/' + question.id + '/navigation?' + queryString, { signal: controller.signal })
            .then(response => { setNavigation(response.data); if (response.data.position) setListPage(Math.ceil(response.data.position / 20)); })
            .catch(() => {});
        return () => controller.abort();
    }, [question.id, queryString, userId, study]);

    useEffect(() => {
        if (started == null) return;
        const interval = setInterval(() => setClock(Date.now()), 250);
        return () => clearInterval(interval);
    }, [started]);

    useEffect(() => {
        if (showList) drawer.current?.showModal();
        else drawer.current?.close();
    }, [showList]);

    useEffect(() => {
        if (zoom) zoomDialog.current?.showModal();
        else zoomDialog.current?.close();
    }, [zoom]);

    useEffect(() => {
        if (reveal) solutionPanel.current?.scrollIntoView({ block: 'nearest' });
    }, [reveal]);

    function openDiagram(url: string) {
        setZoomLevel(1);
        setZoom(url);
    }

    function adjustZoom(delta: number) {
        setZoomLevel(level => Math.min(3, Math.max(0.5, level + delta)));
    }

    useEffect(() => {
        if (!showList) return;
        const controller = new AbortController();
        const params = new URLSearchParams(queryString);
        params.set('page', String(listPage));
        practiceFetch<{ data: PracticeListItem[]; pagination: { totalPages: number } }>('/api/questions?' + params, { signal: controller.signal })
            .then(response => { setList(response); setListError(false); })
            .catch(() => { if (!controller.signal.aborted) setListError(true); });
        return () => controller.abort();
    }, [showList, listPage, queryString]);

    function pauseTimer() {
        if (started != null) setElapsed(elapsed + Math.max(0, Date.now() - started));
        setStarted(undefined);
    }

    function toggleTimer() {
        if (started != null) pauseTimer();
        else {
            const now = Date.now();
            setTimerVisible(true);
            setClock(now);
            setStarted(now);
        }
    }

    function select(id: string) {
        if (!attempt && ready && !busy.current) setSelected(id);
    }

    async function request<T>(url: string, kind: string, body: unknown): Promise<T | undefined> {
        if (busy.current) return;
        busy.current = true;
        setPending(kind);
        setError('');
        try {
            return await practiceFetch<T>(url, { method: 'POST', headers: json, body: JSON.stringify(body) });
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Please try again.');
        } finally {
            busy.current = false;
            setPending('');
        }
    }

    async function submit() {
        if (!selected || attempt || !ready || busy.current) return;
        if (submission.current?.option !== selected) {
            submission.current = {
                option: selected,
                id: crypto.randomUUID(),
                timeMs: elapsed + (started == null ? 0 : Math.max(0, Date.now() - started)),
            };
        }
        pauseTimer();
        const result = await request<{ attempt: PracticeAttempt }>('/api/attempts', 'answer', {
            questionId: question.id, optionSelected: selected, requestId: submission.current.id,
            timeMs: submission.current.timeMs, hintToken, solutionToken: previousSolutionToken, retry,
        });
        if (result) {
            trackProductEvent('Practice Answer Submitted');
            setAttempt(result.attempt);
            if (!userId) saveGuestProgress(question.id, result.attempt);
        }
    }

    async function revealHint() {
        const data = await request<{ hint: string; hintToken: string }>('/api/questions/' + question.id + '/reveal', 'hint', { action: 'hint' });
        if (data) { setHint(data.hint); setHintToken(data.hintToken); }
    }

    async function revealSolution() {
        if (reveal) { setReveal(undefined); return; }
        const data = await request<Reveal>('/api/questions/' + question.id + '/reveal', 'solution', {
            action: 'solution', answerToken: attempt?.answerToken, attemptId: attempt?.id,
        });
        if (data) { setReveal(data); setPreviousSolutionToken(data.solutionToken); }
    }

    function tryAgain() {
        setRetry(true);
        setAttempt(null);
        setSelected('');
        setReveal(undefined);
        setError('');
        setElapsed(0);
        submission.current = null;
    }

    function next() {
        if (busy.current) return;
        if (!attempt && !userId) saveGuestProgress(question.id, 'skipped');
        router.push(navigation?.next ? detailHref(navigation.next) : catalogHref);
    }

    const shortcuts = useEffectEvent((event: KeyboardEvent) => {
        const target = event.target;
        if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || showList || reportOpen || zoom ||
            target instanceof HTMLElement && target.closest('input, textarea, select, button, a, [contenteditable], [role="dialog"]')) return;
        const typedOption = question.options.find(option => option.id === event.key.toUpperCase());
        const option = typedOption || (/^[1-4]$/.test(event.key) ? question.options[Number(event.key) - 1] : undefined);
        if (option && !attempt) {
            event.preventDefault();
            select(option.id);
        } else if (event.key === 'Backspace' && selected && !attempt) {
            event.preventDefault();
            select('');
        } else if (event.key === 'Enter' && selected && !attempt) {
            event.preventDefault();
            void submit();
        } else if (event.key === 'ArrowRight' && navigation?.next) {
            event.preventDefault();
            next();
        } else if (event.key === 'ArrowLeft' && navigation?.previous && !busy.current) {
            event.preventDefault();
            router.push(detailHref(navigation.previous));
        }
    });

    useEffect(() => {
        function onKey(event: KeyboardEvent) { shortcuts(event); }
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    return (
        <main className="flex h-dvh flex-col overflow-hidden bg-[#0f0f0f] text-neutral-200">
            <header className="z-30 flex h-14 shrink-0 items-center gap-2 border-b border-neutral-800 bg-[#1a1a1a] px-3 sm:gap-4 sm:px-4 lg:px-6">
                <Link href={catalogHref} aria-label={study ? 'Back to study library' : 'Back to questions'} className={'flex min-h-11 items-center gap-2 text-neutral-400 transition-colors hover:text-white ' + focus}>
                    <ChevronLeftIcon sx={{ fontSize: '1.25rem' }} />
                    <span className="hidden text-sm font-medium sm:inline">Back</span>
                </Link>
                {!attempt && <button type="button" onClick={toggleTimer} aria-label={started == null ? 'Start stopwatch' : 'Pause stopwatch'} title={started == null ? 'Start stopwatch' : 'Pause stopwatch'}
                    className={'flex min-h-11 items-center gap-2 rounded-full border px-2.5 text-sm transition-colors sm:px-3 ' + focus + (timerVisible
                        ? ' border-amber-500/30 bg-amber-500/15 text-amber-400 hover:bg-amber-500/20'
                        : ' border-transparent text-neutral-500 hover:bg-neutral-800 hover:text-neutral-300')}
                    disabled={!ready || Boolean(pending)}>
                    <TimerIcon sx={{ fontSize: '1rem' }} />
                    {timerVisible ? <span className="font-mono font-bold tabular-nums">{duration(time)}</span> : <span className="hidden text-xs sm:inline">Timer</span>}
                </button>}
                <nav aria-label="Question navigation" className="ml-auto flex items-center gap-1">
                    {!study && <button type="button" onClick={() => setShowList(true)} aria-label="Open question list" title="Question list" className={navButton + ' mr-1 gap-2'}>
                        <SplitscreenIcon sx={{ fontSize: '1.15rem' }} />
                        {navigation?.position && <span className="text-xs tabular-nums">{navigation.position}/{navigation.total}</span>}
                    </button>}
                    {navigation?.previous ? <Link aria-label="Previous question" title="Previous question" href={detailHref(navigation.previous)} className={navButton}><ChevronLeftIcon sx={{ fontSize: '1.25rem' }} /></Link>
                        : <button type="button" aria-label="Previous question" title="No previous question" disabled className={navButton}><ChevronLeftIcon sx={{ fontSize: '1.25rem' }} /></button>}
                    {navigation?.next ? <Link aria-label="Next question" title="Next question" href={detailHref(navigation.next)} className={navButton}><ChevronRightIcon sx={{ fontSize: '1.25rem' }} /></Link>
                        : <button type="button" aria-label="Next question" title="End of list" disabled className={navButton}><ChevronRightIcon sx={{ fontSize: '1.25rem' }} /></button>}
                </nav>
            </header>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
                <section aria-labelledby="practice-question" className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto [scrollbar-color:#525252_transparent] [scrollbar-width:thin]">
                    <div className="max-w-4xl p-4 sm:p-6 lg:p-8">
                        <h1 id="practice-question" className="mb-4 text-2xl font-bold text-white">{question.number ? 'Question #' + question.number : 'Practice question'}</h1>
                        <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2">
                            <span className={'rounded-full border px-3 py-1 text-sm font-semibold ' + (difficultyColors[question.difficulty] || difficultyColors.MEDIUM)}>
                                {question.difficulty.charAt(0) + question.difficulty.slice(1).toLowerCase()}
                            </span>
                            <span className="text-sm text-neutral-400" aria-hidden="true">•</span>
                            <span className="text-sm font-medium text-neutral-300">{question.source.exam.includes(String(question.source.year)) ? question.source.exam : question.source.exam + ' ' + question.source.year}</span>
                            {question.source.shift && <>
                                <span className="text-sm text-neutral-400" aria-hidden="true">•</span>
                                <span className="text-sm text-neutral-400">{question.source.shift.split(' - ')[0]}</span>
                            </>}
                            {(question.topic || question.pattern) && <>
                                <span className="text-sm text-neutral-400" aria-hidden="true">•</span>
                                <span className="rounded-full border border-violet-500/30 bg-violet-500/15 px-3 py-1 text-xs font-semibold text-violet-400">{question.topic || getTopicName(question.pattern)}</span>
                            </>}
                            <div className="ml-auto flex flex-wrap items-center gap-2">
                                {user ? <StudyTools questionId={question.id} canReview={Boolean(attempt)} />
                                    : <AuthActionGuard><button type="button" title="Bookmark question" aria-label="Bookmark question" className={toolButton + ' hover:text-yellow-500'}><BookmarkIcon sx={{ fontSize: '1.25rem' }} /></button></AuthActionGuard>}
                                <AuthActionGuard onAction={() => setReportOpen(true)}>
                                    <button type="button" title="Report question" aria-label="Report question" className={toolButton + ' hover:text-rose-400'}><WarningIcon sx={{ fontSize: '1.25rem' }} /></button>
                                </AuthActionGuard>
                            </div>
                        </div>
                        <QuestionContent text={question.text} imageUrl={question.image} onImageClick={openDiagram} className="mb-8 min-w-0 overflow-x-auto" />
                        {question.hasHint && !attempt && !hint && <button type="button" onClick={() => void revealHint()} disabled={!ready || Boolean(pending)}
                            className={secondary}><LightbulbIcon sx={{ fontSize: '1rem' }} /> {pending === 'hint' ? 'Loading hint…' : 'Show hint'}</button>}
                        {hint && <aside className="mt-4 overflow-x-auto rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
                            <h2 className="mb-1 font-bold text-amber-400">Hint</h2>
                            <MathText>{hint}</MathText>
                        </aside>}

                        {reveal && <section ref={solutionPanel} className="mt-4 min-w-0 rounded-xl border border-neutral-700 bg-neutral-800/50 p-4" aria-labelledby="practice-solution">
                            <div className="mb-3 flex items-center justify-between">
                                <h2 id="practice-solution" className="flex items-center gap-2 text-base font-bold text-amber-400"><LightbulbIcon sx={{ fontSize: '1rem' }} /> Solution</h2>
                                <button type="button" aria-label="Hide solution" title="Hide solution" onClick={() => setReveal(undefined)} className={toolButton}><CloseIcon sx={{ fontSize: '1rem' }} /></button>
                            </div>
                            <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2">
                                <CheckCircleOutlinedIcon className="text-emerald-400" sx={{ fontSize: '1rem' }} />
                                <span className="text-xs text-neutral-400">Correct:</span>
                                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-xs font-bold text-emerald-400">Option {reveal.correctOption}</span>
                            </div>
                            {reveal.solution ? <div className="overflow-x-auto"><SolutionContent solution={reveal.solution} /></div>
                                : <p className="py-2 text-sm italic text-neutral-400">Detailed explanation is currently being reviewed.</p>}
                            {user && <AskAIClarification questionId={question.id} solutionToken={reveal.solutionToken} />}
                        </section>}
                    </div>
                </section>

                <section aria-label="Answer options" className="z-20 flex max-h-[46dvh] min-h-0 shrink-0 flex-col border-t border-neutral-800 bg-[#1a1a1a] shadow-2xl lg:h-full lg:max-h-none lg:w-[420px] lg:border-l lg:border-t-0 lg:shadow-none">
                    <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-color:#525252_transparent] [scrollbar-width:thin]">
                        {attempt && <div className="space-y-3 border-b border-neutral-800 p-3 lg:p-4" role="status">
                            <div className={'rounded-xl border py-2 text-center text-sm font-bold lg:py-3 ' + (attempt.is_correct
                                ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400' : 'border-rose-500/30 bg-rose-500/15 text-rose-400')}>
                                {attempt.is_correct ? '✓ Correct Answer!' : '✗ Incorrect Answer'}
                            </div>
                            {(attempt.time_ms > 0 || attempt.is_assisted || attempt.is_retry) && <div className="flex flex-wrap justify-center gap-2 rounded-lg border border-neutral-800 bg-neutral-800/50 p-2 text-center text-xs text-neutral-400">
                                {attempt.time_ms > 0 && <span>Time Taken <span className="ml-1 font-mono font-medium text-neutral-200">{duration(attempt.time_ms)}</span></span>}
                                {attempt.is_assisted && <span>Assisted</span>}
                                {attempt.is_retry && <span>Retry</span>}
                            </div>}
                        </div>}
                        <fieldset className="min-w-0 space-y-2 p-3 lg:space-y-3 lg:p-4">
                            <legend className="sr-only">Answer options</legend>
                            {question.options.map(option => {
                                const { image } = option;
                                const picked = selected === option.id;
                                const correct = reveal?.correctOption === option.id || (picked && attempt?.is_correct);
                                const incorrect = picked && attempt && !attempt.is_correct;
                                const state = correct ? optionColors.correct : incorrect ? optionColors.incorrect : picked ? optionColors.picked
                                    : attempt ? optionColors.dimmed : optionColors.idle;
                                const marker = correct ? 'bg-emerald-500 text-white' : incorrect ? 'bg-rose-500 text-white'
                                    : picked ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white' : 'bg-neutral-700 text-neutral-300';
                                return (
                                    <div key={option.id} className={'relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 rounded-xl border p-3 transition-all duration-200 focus-within:ring-2 focus-within:ring-amber-500 lg:gap-x-4 lg:p-4 ' + state}>
                                        <label className={'contents after:absolute after:inset-0 after:rounded-xl ' + (attempt || pending || !ready ? '' : 'after:cursor-pointer')}>
                                            <input type="radio" name="answer" value={option.id} aria-labelledby={'answer-marker-' + option.id + ' answer-text-' + option.id}
                                                checked={picked} disabled={Boolean(attempt || pending || !ready)} onChange={() => select(option.id)} className="sr-only" />
                                            <span id={'answer-marker-' + option.id} className={'grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-bold lg:h-10 lg:w-10 ' + marker}>
                                                {correct ? <CheckCircleOutlinedIcon aria-label={'Option ' + option.id + ', correct'} sx={{ fontSize: '1.1rem' }} /> : option.id}
                                            </span>
                                            <span id={'answer-text-' + option.id} className="min-w-0 overflow-x-auto text-sm text-neutral-200">
                                                {option.text && <MathText>{option.text.replaceAll('[IMAGE]', '')}</MathText>}
                                            </span>
                                        </label>
                                        {image && <button type="button" aria-label={'Enlarge option ' + option.id + ' diagram'} onClick={() => openDiagram(image)}
                                            className={'relative z-10 col-start-2 mt-2 w-fit max-w-full cursor-zoom-in rounded-lg transition-opacity hover:opacity-90 ' + focus}>
                                            <Image unoptimized src={image} width={480} height={320} alt={'Option ' + option.id + ' diagram'} className="h-auto max-h-40 w-auto max-w-full rounded-lg border border-neutral-700 bg-white p-1 object-contain" />
                                        </button>}
                                    </div>
                                );
                            })}
                        </fieldset>
                    </div>
                    <div className="shrink-0 space-y-3 border-t border-neutral-800 bg-neutral-900/50 p-3 lg:p-4">
                        {restoreError && <p role="alert" className="text-sm text-rose-400">{restoreError} <button type="button" onClick={() => setRestores(value => value + 1)} className="underline">Retry</button></p>}
                        {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
                        {attempt ? <div className="flex flex-wrap gap-2">
                            <button type="button" disabled={Boolean(pending)} onClick={next} className={primary + ' flex-1'}>{navigation?.next ? 'Next Question' : study ? 'Back to Study Library' : 'Back to Questions'} <ArrowForwardIcon sx={{ fontSize: '1rem' }} /></button>
                            <button type="button" disabled={Boolean(pending)} onClick={() => void revealSolution()} className={solutionButton}>{reveal ? 'Hide' : pending === 'solution' ? 'Loading…' : 'Solution'}</button>
                            {(!attempt.is_correct || attempt.is_assisted) && <button type="button" aria-label="Retry question" title="Retry question" disabled={Boolean(pending)} onClick={tryAgain} className={secondary}><RotateLeftIcon sx={{ fontSize: '1rem' }} /></button>}
                        </div> : <div className="flex gap-2">
                            <button type="button" onClick={() => void submit()} disabled={!selected || !ready || Boolean(pending)} className={primary + ' flex-1'}>{pending === 'answer' ? 'Submitting…' : 'Submit Answer'}</button>
                            <button type="button" onClick={() => select('')} disabled={!selected || !ready || Boolean(pending)} className={secondary + ' hover:border-rose-500/50 hover:text-rose-400'}>Clear</button>
                            <button type="button" onClick={next} disabled={Boolean(pending)} className={secondary}>Skip</button>
                        </div>}
                        <p className="hidden text-center text-xs text-neutral-400 lg:block"><kbd className={keyHint}>A–D / 1–4</kbd> select · <kbd className={keyHint}>Enter</kbd> submit · <kbd className={keyHint}>⌫</kbd> clear · <kbd className={keyHint}>← / →</kbd> browse</p>
                    </div>
                </section>
            </div>

            <dialog ref={drawer} onClose={() => setShowList(false)} className="m-0 mt-auto h-[65dvh] w-full max-w-none overflow-hidden rounded-t-2xl border border-neutral-800 bg-[#1a1a1a] text-neutral-200 shadow-2xl backdrop:bg-black/70 sm:mr-auto sm:mt-0 sm:h-dvh sm:max-h-none sm:w-[min(100vw,520px)] sm:rounded-none">
                <div className="flex h-full flex-col">
                    <header className="flex shrink-0 items-center justify-between gap-2 border-b border-neutral-800 p-4">
                        <h2 className="flex items-center gap-2 text-lg font-bold text-white">Question list <ChevronRightIcon className="text-neutral-500" sx={{ fontSize: '1.25rem' }} /></h2>
                        <div className="flex items-center gap-3">
                            {navigation?.position && <span className="text-sm text-neutral-400">{navigation.position}/{navigation.total}</span>}
                            <button type="button" aria-label="Close question list" onClick={() => setShowList(false)} className={toolButton}><CloseIcon sx={{ fontSize: '1.25rem' }} /></button>
                        </div>
                    </header>
                    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4 [scrollbar-color:#525252_transparent] [scrollbar-width:thin]">
                        {listError ? <p role="alert" className="text-sm text-rose-400">Could not load the question list.</p>
                            : !list ? <p className="text-sm text-neutral-400">Loading questions…</p>
                            : list.data.map(item => {
                                const local = userId ? null : guestProgress(item.id);
                                const status = item.id === question.id && attempt ? attempt.is_correct ? 'Solved' : 'Incorrect'
                                    : local === 'skipped' ? 'Skipped' : local ? local.is_correct ? 'Solved' : 'Incorrect'
                                    : item.status === 'correct' ? 'Solved' : item.status === 'wrong' ? 'Incorrect' : 'Unattempted';
                                const current = item.id === question.id;
                                return <Link key={item.id} href={detailHref(item.slug)} aria-current={current ? 'page' : undefined} onClick={() => setShowList(false)}
                                    className={'flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm transition-colors ' + focus + (current
                                        ? ' border-amber-500/50 bg-amber-500/10 text-amber-400' : ' border-neutral-800 bg-neutral-800/30 text-neutral-200 hover:border-neutral-700 hover:bg-neutral-800')}>
                                    <span className="truncate">{item.questionNumber && '#' + item.questionNumber + ' · '}{item.topic || getTopicName(item.pattern)}</span>
                                    <span className={'shrink-0 text-xs ' + (status === 'Solved' ? 'text-emerald-400' : status === 'Incorrect' ? 'text-rose-400' : 'text-neutral-400')}>{status}</span>
                                </Link>;
                            })}
                    </div>
                    {list && list.pagination.totalPages > 1 && <nav aria-label="Question list pages" className="flex shrink-0 items-center justify-between gap-2 border-t border-neutral-800 p-4 text-sm">
                        <button type="button" disabled={listPage === 1} onClick={() => setListPage(page => page - 1)} className={secondary}>Previous</button>
                        <span>{listPage} / {list.pagination.totalPages}</span>
                        <button type="button" disabled={listPage >= list.pagination.totalPages} onClick={() => setListPage(page => page + 1)} className={secondary}>Next</button>
                    </nav>}
                </div>
            </dialog>

            <dialog ref={zoomDialog} aria-label="Enlarged diagram" onClose={() => setZoom('')}
                onKeyDown={event => {
                    const delta = event.key === '+' || event.key === '=' ? 0.25 : event.key === '-' ? -0.25 : 0;
                    if (delta) { event.preventDefault(); adjustZoom(delta); }
                }}
                className="m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent text-white backdrop:bg-black/95 backdrop:backdrop-blur-md">
                <div className="absolute right-4 top-4 z-10 flex items-center gap-3 sm:right-6 sm:top-6">
                    <div className="flex items-center gap-1 rounded-full border border-neutral-700 bg-neutral-800/80 p-1.5 backdrop-blur">
                        <button type="button" aria-label="Zoom out" title="Zoom out (-)" onClick={() => adjustZoom(-0.25)} disabled={zoomLevel <= 0.5} className={zoomButton}><ZoomOut size={20} /></button>
                        <span className="min-w-12 text-center font-mono text-sm text-neutral-300">{Math.round(zoomLevel * 100)}%</span>
                        <button type="button" aria-label="Zoom in" title="Zoom in (+)" onClick={() => adjustZoom(0.25)} disabled={zoomLevel >= 3} className={zoomButton}><ZoomIn size={20} /></button>
                    </div>
                    <button type="button" aria-label="Close diagram" onClick={() => setZoom('')} className={zoomButton + ' border border-neutral-700 bg-neutral-800/80 backdrop-blur'}><CloseIcon sx={{ fontSize: '1.5rem' }} /></button>
                </div>
                <div className="absolute inset-0 grid overflow-auto p-4" onClick={event => { if (event.target === event.currentTarget) setZoom(''); }}>
                    {zoom && <Image unoptimized src={zoom} width={900} height={640} alt="Enlarged diagram" className="mx-auto my-auto min-h-0 w-auto max-w-none rounded-lg object-contain transition-[height] duration-200"
                        style={{ maxHeight: (90 * zoomLevel) + 'dvh', maxWidth: (90 * zoomLevel) + 'vw', height: (640 * zoomLevel) + 'px' }} />}
                </div>
            </dialog>

            <ReportModal isOpen={reportOpen} onClose={() => setReportOpen(false)} questionId={question.id}
                questionDisplayId={question.number?.toString()} questionTitle={question.text} />
        </main>
    );
}
