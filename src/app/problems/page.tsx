'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import Header from '@/components/layout/Header';
import { MathText } from '@/components/ui/MathText';
import { CustomSelect } from '@/components/ui/CustomSelect';
import { ActiveFilters, type ActiveFiltersProps } from './ActiveFilters';
import {
    CalculateOutlinedIcon, PsychologyOutlinedIcon, TrackChangesOutlinedIcon,
    MenuBookOutlinedIcon, ChevronLeftIcon, ChevronRightIcon, SearchIcon, DocumentIcon,
    CheckCircleOutlinedIcon, BookmarkIcon, TrendingUpIcon, ExpandMoreIcon, CloseIcon, GridIcon,
} from '@/components/icons';
import { getTopicName, getPatternCode } from '@/lib/topicMapping';
import { parsePracticeFilters, type PracticeListItem } from '@/lib/practice';
import { guestProgress, practiceFetch } from '@/lib/practice-browser';

type Facets = { data: { code: string; subject: string; count: number; name: string }[]; years: number[] };
type Catalog = { data: PracticeListItem[]; pagination: { page: number; totalPages: number; total: number; limit: number } };

const quantTopicGroups = [
    {
        label: 'Arithmetic',
        topics: ['Percentage', 'Profit & Loss', 'Simple Interest', 'Compound Interest', 'Ratio & Proportion', 'Mixture & Alligation', 'Average', 'Time & Work', 'Pipe & Cistern', 'Time Speed & Distance', 'Train', 'Boat & Stream'],
    },
    {
        label: 'Number System',
        topics: ['Number System', 'HCF & LCM', 'Simplification', 'Power Indices & Surds'],
    },
    {
        label: 'Advanced Maths',
        topics: ['Algebra', 'Trigonometry', 'Geometry', 'Mensuration 2D', 'Mensuration 3D', 'Coordinate Geometry', 'Height & Distance'],
    },
    {
        label: 'Data',
        topics: ['Data Interpretation'],
    },
];

const reasoningTopicGroups = [
    {
        label: 'Verbal Reasoning',
        topics: ['Analogy', 'Classification', 'Coding-Decoding', 'Series', 'Missing Number'],
    },
    {
        label: 'Logical Reasoning',
        topics: ['Blood Relations', 'Direction Sense', 'Order & Ranking', 'Sitting Arrangement', 'Syllogism', 'Venn Diagram'],
    },
    {
        label: 'Non-Verbal Reasoning',
        topics: ['Dice & Cube', 'Clock & Calendar', 'Counting Figures', 'Mirror & Water Image', 'Paper Cutting', 'Embedded Figures', 'Matrix'],
    },
    {
        label: 'Analytical',
        topics: ['Statement & Conclusion'],
    },
];

type ProgressStats = { totalAttempted: number; totalCorrect: number; accuracy: number };
const emptyStats: ProgressStats = { totalAttempted: 0, totalCorrect: 0, accuracy: 0 };

function ProblemsPageContent() {
    const params = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const { user, loading: authLoading } = useAuth();
    const filters = parsePracticeFilters(params);
    const activeSection = filters.subject || 'QUANT';
    const [progress, setProgress] = useState<{ userId: string; section: string; stats: ProgressStats }>();
    const [topicDropdownOpen, setTopicDropdownOpen] = useState(false);
    const [topicSearchQuery, setTopicSearchQuery] = useState('');
    const topicDropdownRef = useRef<HTMLDivElement>(null);
    const [facets, setFacets] = useState<Facets>();
    const [catalog, setCatalog] = useState<Catalog>();
    const [filterError, setFilterError] = useState(false);
    const [error, setError] = useState('');
    const [refresh, setRefresh] = useState(0);
    const [loading, setLoading] = useState(true);
    const query = new URLSearchParams(params);
    query.set('section', activeSection);
    const queryKey = query.toString();

    useEffect(() => {
        const controller = new AbortController();
        practiceFetch<Facets>('/api/questions/patterns', { signal: controller.signal })
            .then(setFacets).catch(() => { if (!controller.signal.aborted) setFilterError(true); });
        return () => controller.abort();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        let active = true;
        practiceFetch<Catalog>('/api/questions?' + queryKey, { signal: controller.signal })
            .then(data => { if (active) { setCatalog(data); setError(''); } })
            .catch(error => { if (active) setError(error.message); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; controller.abort(); };
    }, [queryKey, user?.id, refresh]);

    function change(key: string, values: string[]) {
        setLoading(true);
        if (key !== 'page') query.delete('page');
        if (key === 'section') {
            query.delete('pattern');
            setTopicDropdownOpen(false);
            setTopicSearchQuery('');
        }
        if (key === 'clear') {
            for (const filter of ['pattern', 'difficulty', 'year', 'filter', 'query']) query.delete(filter);
        }
        query.delete(key);
        values.filter(Boolean).forEach(value => query.append(key, value));
        if (query.toString() === queryKey) {
            setLoading(false);
            return;
        }
        router.push(pathname + '?' + query.toString(), { scroll: key === 'page' });
    }

    const pagination = catalog?.pagination ?? { page: 1, limit: 20, totalPages: 1, total: 0 };
    const linkParams = new URLSearchParams(query);
    linkParams.delete('page');
    linkParams.delete('limit');
    const topics = facets?.data.filter(topic => topic.subject === activeSection) || [];

    useEffect(() => {
        if (!topicDropdownOpen) return;
        const closeOnOutsideClick = (event: MouseEvent) => {
            if (!topicDropdownRef.current?.contains(event.target as Node)) setTopicDropdownOpen(false);
        };
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            setTopicDropdownOpen(false);
            topicDropdownRef.current?.querySelector('button')?.focus();
        };
        document.addEventListener('mousedown', closeOnOutsideClick);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('mousedown', closeOnOutsideClick);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [topicDropdownOpen]);

    useEffect(() => {
        if (!user?.id || authLoading) return;
        const userId = user.id;
        const controller = new AbortController();
        const loadProgress = () => {
            practiceFetch<{ data: { stats: ProgressStats } }>('/api/user/progress?section=' + activeSection, { signal: controller.signal })
                .then(({ data }) => { if (!controller.signal.aborted) setProgress({ userId, section: activeSection, stats: data.stats }); })
                .catch(() => {});
        };
        loadProgress();
        window.addEventListener('focus', loadProgress);
        return () => {
            controller.abort();
            window.removeEventListener('focus', loadProgress);
        };
    }, [activeSection, authLoading, user?.id]);

    const userStats = progress && progress.userId === user?.id && progress.section === activeSection ? progress.stats : emptyStats;
    const questions = catalog?.data ?? [];
    const accentColor = activeSection === 'QUANT' ? 'amber' : 'violet';
    const searchQuery = filters.search;
    const difficulty = filters.difficulty || 'All';
    const yearFilter = filters.year ? String(filters.year) : 'All';
    const statusFilter = filters.status || 'all';
    const years = [...new Set([...(filters.year ? [filters.year] : []), ...(facets?.years || [])])].sort((a, b) => b - a);
    const topicName = (code: string) => topics.find(topic => topic.code === code)?.name || getTopicName(code);
    const activeTopic = filters.topics.length === 0 ? 'All' : filters.topics.length === 1 ? topicName(filters.topics[0]) : filters.topics.length + ' Topics';
    const topicGroups = activeSection === 'QUANT' ? quantTopicGroups : reasoningTopicGroups;
    const visibleTopics = topics.filter(topic => topic.name.toLowerCase().includes(topicSearchQuery.trim().toLowerCase()));
    const groups = topicGroups.map(group => ({ label: group.label, codes: group.topics.map(getPatternCode) }));
    const groupedCodes = new Set(groups.flatMap(group => group.codes));
    const filteredTopicGroups = [
        ...groups.map(group => ({ label: group.label, topics: group.codes.flatMap(code => visibleTopics.filter(topic => topic.code === code)) })),
        { label: 'Other Topics', topics: visibleTopics.filter(topic => !groupedCodes.has(topic.code)) },
    ].filter(group => group.topics.length > 0);

    const statusLabels: Record<string, string> = { unattempted: 'Unattempted', unanswered: 'Unattempted', bookmarked: 'Bookmarked', wrong: 'Incorrect', correct: 'Solved' };
    const activeFilters: ActiveFiltersProps['filters'] = filters.topics.map(code => ({
        type: 'Topic', value: code, label: topicName(code), onRemove: () => change('pattern', filters.topics.filter(value => value !== code)),
    }));
    if (filters.difficulty) activeFilters.push({ type: 'Difficulty', value: difficulty, label: difficulty.charAt(0) + difficulty.slice(1).toLowerCase(), onRemove: () => change('difficulty', []) });
    if (filters.year) activeFilters.push({ type: 'Year', value: yearFilter, label: yearFilter, onRemove: () => change('year', []) });
    if (filters.status) activeFilters.push({ type: 'Status', value: statusFilter, label: statusLabels[statusFilter], onRemove: () => change('filter', []) });
    if (searchQuery) activeFilters.push({ type: 'Search', value: searchQuery, label: '“' + searchQuery + '”', onRemove: () => change('query', []) });

    const clearAllFilters = () => change('clear', []);
    const updatePage = (page: number) => change('page', [String(page)]);
    const startItem = (pagination.page - 1) * pagination.limit + 1;
    const endItem = Math.min(pagination.page * pagination.limit, pagination.total);

    const getPageNumbers = () => {
        const totalPages = pagination.totalPages;
        const current = pagination.page;
        const pages: (number | string)[] = [];
        if (totalPages <= 7) {
            for (let i = 1; i <= totalPages; i++) pages.push(i);
        } else {
            if (current <= 3) pages.push(1, 2, 3, 4, '...', totalPages);
            else if (current >= totalPages - 2) pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
            else pages.push(1, '...', current - 1, current, current + 1, '...', totalPages);
        }
        return pages;
    };

    return (
        <main className="min-h-screen bg-[#0a0a0a]">
            <h1 className="sr-only">SSC CGL practice</h1>

            <div className="w-full px-6 lg:px-12 py-8">

                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-8">
                    <div className="inline-flex p-1.5 bg-[#141414] rounded-full border border-[#1f1f1f] self-start relative">
                        {['QUANT', 'REASONING'].map((section) => (
                            <button
                                key={section}
                                onClick={() => change('section', [section])}
                                aria-pressed={activeSection === section}
                                className={`relative flex items-center gap-2 px-3 py-3 rounded-full text-sm sm:gap-3 sm:px-6 sm:text-base font-medium transition-colors z-10 ${activeSection === section ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
                                    }`}
                            >
                                {section === 'QUANT' ? (
                                    <>
                                        <CalculateOutlinedIcon sx={{ fontSize: '1.4rem' }} />
                                        Quantitative Aptitude
                                    </>
                                ) : (
                                    <>
                                        <PsychologyOutlinedIcon sx={{ fontSize: '1.4rem' }} />
                                        Reasoning
                                    </>
                                )}

                                {activeSection === section && (
                                    <motion.div
                                        layoutId="activeTabPill"
                                        className={`absolute inset-0 rounded-full -z-10 ${section === 'QUANT'
                                            ? 'bg-gradient-to-r from-amber-500 to-orange-500 shadow-lg shadow-amber-500/25'
                                            : 'bg-gradient-to-r from-violet-500 to-purple-500 shadow-lg shadow-violet-500/25'
                                            }`}
                                        transition={{ type: "spring", bounce: 0.15, duration: 0.5 }}
                                    />
                                )}
                            </button>
                        ))}
                    </div>

                    {!authLoading && user && userStats.totalAttempted > 0 && (
                        <div className="flex items-center gap-3 sm:gap-6 bg-[#141414] p-2 pr-6 rounded-[24px] border border-[#1f1f1f] self-start xl:self-auto">
                            <div className="hidden sm:flex items-center gap-3 pl-4 border-r border-[#1f1f1f] pr-6">
                                <div className="text-right">
                                    <p className="text-xs text-neutral-500 font-medium">Accuracy</p>
                                    <p className={`text-sm font-bold ${userStats.accuracy >= 80 ? 'text-emerald-400' : userStats.accuracy >= 50 ? 'text-amber-400' : 'text-neutral-300'}`}>
                                        {userStats.accuracy}%
                                    </p>
                                </div>
                                <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center relative ${userStats.accuracy >= 80 ? 'border-emerald-500/20' : userStats.accuracy >= 50 ? 'border-amber-500/20' : 'border-[#1f1f1f]'}`}>
                                    <TrackChangesOutlinedIcon sx={{ fontSize: '1rem' }} className={userStats.accuracy >= 80 ? 'text-emerald-400' : userStats.accuracy >= 50 ? 'text-amber-400' : 'text-neutral-500'} />
                                </div>
                            </div>

                            <div className="flex items-center gap-4 pl-2">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2 text-xs text-neutral-400 font-medium">
                                        <TrendingUpIcon sx={{ fontSize: '1rem' }} className={activeSection === 'QUANT' ? 'text-amber-400' : 'text-violet-400'} />
                                        <span>Solved</span>
                                        <span className={activeSection === 'QUANT' ? 'text-amber-400 font-bold' : 'text-violet-400 font-bold'}>
                                            {userStats.totalCorrect}
                                        </span>
                                        <span className="text-neutral-600">/</span>
                                        <span className="text-neutral-500">{userStats.totalAttempted} attempted</span>
                                    </div>
                                    <div className="w-32 sm:w-40 h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                                        <div
                                            className={`h-full rounded-full transition-all duration-1000 ${activeSection === 'QUANT' ? 'bg-amber-500' : 'bg-violet-500'}`}
                                            style={{ width: `${userStats.totalAttempted > 0 ? (userStats.totalCorrect / userStats.totalAttempted) * 100 : 0}%` }}
                                        ></div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-1 gap-8">
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                            <div className="xl:col-span-2 relative z-40" ref={topicDropdownRef}>
                                <button
                                    onClick={() => setTopicDropdownOpen(!topicDropdownOpen)}
                                    aria-expanded={topicDropdownOpen}
                                    className={`flex items-center justify-between w-full h-[48px] px-4 bg-[#141414] border rounded-full outline-none transition-colors text-sm font-medium ${topicDropdownOpen
                                        ? accentColor === 'amber'
                                            ? 'border-amber-500/50 ring-1 ring-amber-500/20'
                                            : 'border-violet-500/50 ring-1 ring-violet-500/20'
                                        : 'border-[#1f1f1f] hover:border-[#2b2b2b]'
                                        }`}
                                >
                                    <div className="flex items-center gap-2 truncate">
                                        <MenuBookOutlinedIcon sx={{ fontSize: '1.1rem' }} className="text-neutral-500 shrink-0" />
                                        <span className={`font-semibold truncate ${filters.topics.length === 0
                                            ? 'text-neutral-200'
                                            : accentColor === 'amber'
                                                ? 'text-amber-400'
                                                : 'text-violet-400'
                                            }`}>
                                            {filters.topics.length === 0 ? 'Topic: All' : activeTopic}
                                        </span>
                                    </div>
                                    <ExpandMoreIcon
                                        sx={{ fontSize: '1.2rem' }}
                                        className={`text-neutral-500 transition-transform duration-200 ml-1 shrink-0 ${topicDropdownOpen ? 'rotate-180' : ''}`}
                                    />
                                </button>

                                {topicDropdownOpen && (
                                    <div className="absolute z-50 top-full left-0 w-full sm:w-[500px] mt-2 bg-[#141414] border border-[#1f1f1f] rounded-[24px] shadow-[0_10px_40px_rgba(0,0,0,0.7)] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                                        <div className="p-3 border-b border-[#1f1f1f]/50">
                                            <div className="relative">
                                                <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500 w-4 h-4" />
                                                <input
                                                    type="text"
                                                    placeholder="Search topics..."
                                                    aria-label="Search topics"
                                                    value={topicSearchQuery}
                                                    onChange={(e) => setTopicSearchQuery(e.target.value)}
                                                    className="w-full bg-[#0a0a0a] border border-[#1f1f1f] rounded-2xl pl-10 pr-3 py-2.5 text-sm text-neutral-200 placeholder-neutral-600 outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/20 transition-colors"
                                                    autoFocus
                                                />
                                            </div>
                                        </div>

                                        <div className="p-3 max-h-[400px] overflow-y-auto custom-scrollbar">
                                            {!topicSearchQuery && (
                                                <button
                                                    onClick={() => {
                                                        change('pattern', []);
                                                        setTopicDropdownOpen(false);
                                                        setTopicSearchQuery('');
                                                    }}
                                                    className={`w-full flex items-center gap-3 px-4 py-3 mb-2 text-sm text-left rounded-xl transition-all font-medium ${filters.topics.length === 0
                                                        ? accentColor === 'amber'
                                                            ? 'bg-amber-500/15 text-amber-400'
                                                            : 'bg-violet-500/15 text-violet-400'
                                                        : 'text-neutral-300 hover:bg-neutral-800/80 hover:text-neutral-100'
                                                        }`}
                                                >
                                                    <GridIcon className="w-4 h-4" />
                                                    All Topics
                                                </button>
                                            )}

                                            {!topicSearchQuery && <div className="h-px bg-neutral-800 mb-3" />}

                                            <div className="space-y-5">
                                                {filteredTopicGroups.map((group) => (
                                                    <div key={group.label}>
                                                        <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-neutral-600/80">
                                                            {group.label}
                                                        </div>
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                                                            {group.topics.map((topic) => {
                                                                const selected = filters.topics.includes(topic.code);
                                                                return (
                                                                    <button
                                                                        key={topic.code}
                                                                        aria-pressed={selected}
                                                                        onClick={() => {
                                                                            change('pattern', selected ? filters.topics.filter(code => code !== topic.code) : [...filters.topics, topic.code]);
                                                                        }}
                                                                        className={`px-3 py-2 text-sm text-left rounded-lg transition-all truncate flex items-center justify-between group/item ${selected
                                                                            ? accentColor === 'amber'
                                                                                ? 'bg-amber-500/15 text-amber-400 font-semibold'
                                                                                : 'bg-violet-500/15 text-violet-400 font-semibold'
                                                                            : 'text-neutral-400 hover:bg-neutral-800/60 hover:text-neutral-200'
                                                                            }`}
                                                                    >
                                                                        <span className="truncate">{topic.name}</span>
                                                                        {topic.count > 0 && (
                                                                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${selected
                                                                                ? accentColor === 'amber' ? 'bg-amber-500/20 text-amber-300' : 'bg-violet-500/20 text-violet-300'
                                                                                : 'bg-neutral-800 text-neutral-500 group-hover/item:text-neutral-400'
                                                                                }`}>
                                                                                {topic.count}
                                                                            </span>
                                                                        )}
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                ))}
                                                {filteredTopicGroups.length === 0 && (
                                                    <div className="py-8 text-center text-neutral-500 text-sm">
                                                        {filterError ? 'Topics could not load' : !facets ? 'Loading topics…' : topicSearchQuery ? 'No topics match your search.' : 'No topics available.'}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <form className={user && !authLoading ? "relative xl:col-span-3" : "relative xl:col-span-5"} onSubmit={event => {
                                event.preventDefault();
                                const value = new FormData(event.currentTarget).get('search');
                                change('query', [typeof value === 'string' ? value.trim() : '']);
                            }}>
                                <button type="submit" aria-label="Search" className="absolute left-4 top-1/2 z-10 -translate-y-1/2 text-neutral-500 hover:text-neutral-300">
                                    <SearchIcon sx={{ fontSize: '1.2rem' }} />
                                </button>
                                <input
                                    name="search"
                                    key={searchQuery}
                                    aria-label="Search questions"
                                    defaultValue={searchQuery}
                                    maxLength={120}
                                    placeholder="Search..."
                                    className="w-full h-[48px] pl-10 pr-10 bg-[#141414] border border-[#1f1f1f] rounded-full text-neutral-200 placeholder-neutral-600 outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/20 transition-colors text-sm"
                                />
                                {searchQuery && (
                                    <button type="button" aria-label="Clear search" onClick={() => change('query', [])} className="absolute right-3 top-1/2 z-10 -translate-y-1/2 text-neutral-500 hover:text-neutral-300">
                                        <CloseIcon sx={{ fontSize: '1.1rem' }} />
                                    </button>
                                )}
                            </form>

                            <div className="xl:col-span-3">
                                <CustomSelect
                                    value={difficulty}
                                    onChange={value => change('difficulty', value === 'All' ? [] : [value])}
                                    options={[
                                        { value: 'All', label: 'All Difficulties' },
                                        { value: 'EASY', label: 'Easy' },
                                        { value: 'MEDIUM', label: 'Medium' },
                                        { value: 'HARD', label: 'Hard' },
                                    ]}
                                    prefix="Difficulty: "
                                />
                            </div>

                            <div className="xl:col-span-2">
                                <CustomSelect
                                    value={yearFilter}
                                    onChange={value => change('year', value === 'All' ? [] : [value])}
                                    options={[
                                        { value: 'All', label: 'All Years' },
                                        ...years.map(year => ({ value: String(year), label: String(year) })),
                                    ]}
                                    prefix="Year: "
                                />
                            </div>

                            {user && !authLoading && <div className="xl:col-span-2">
                                <CustomSelect
                                    value={statusFilter}
                                    onChange={value => change('filter', value === 'all' ? [] : [value])}
                                    options={[
                                        { value: 'all', label: 'All Questions' },
                                        { value: 'unattempted', label: 'Unattempted' },
                                        { value: 'bookmarked', label: 'Bookmarked' },
                                        { value: 'wrong', label: 'Incorrect' },
                                        { value: 'correct', label: 'Solved' },
                                    ]}
                                    prefix="Status: "
                                />
                            </div>}
                        </div>

                        <div className="flex items-center justify-between gap-4 mt-6">
                            <ActiveFilters filters={activeFilters} onClearAll={clearAllFilters} />
                        </div>

                        <div className="bg-[#141414] rounded-[24px] border border-[#1f1f1f] mt-6" aria-live="polite" aria-busy={loading}>
                            <div className="hidden md:grid md:grid-cols-[50px_50px_1fr_160px_110px_70px] gap-4 px-5 py-4 text-xs font-semibold text-neutral-400 uppercase tracking-wider rounded-t-[23px] bg-[#1f1f1f]/50 border-b border-[#1f1f1f]">
                                <div className="text-center">#</div>
                                <div className="text-center flex items-center justify-center gap-1 group/status">
                                    Status
                                    <div className="relative cursor-help" tabIndex={0} aria-label="Status guide">
                                        <div className="w-3.5 h-3.5 rounded-full border border-neutral-500 text-neutral-500 flex items-center justify-center text-[8px] font-bold opacity-60 hover:opacity-100 transition-opacity">?</div>

                                        <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-52 p-4 bg-[#1f1f1f] border border-[#2b2b2b] rounded-[24px] shadow-[0_10px_40px_rgba(0,0,0,0.7)] text-xs lowercase tracking-normal space-y-3 opacity-0 group-hover/status:opacity-100 group-focus-within/status:opacity-100 transition-opacity pointer-events-none z-50">
                                            <p className="text-neutral-400 uppercase font-bold tracking-widest text-[10px] border-b border-[#2b2b2b] pb-2 mb-2">Status Guide</p>
                                            <div className="flex items-center gap-3 text-neutral-300">
                                                <div className="w-6 h-6 flex items-center justify-center">
                                                    <div className="w-2 h-2 rounded-full border border-neutral-600 bg-neutral-600/20"></div>
                                                </div>
                                                <span className="font-medium">Unattempted</span>
                                            </div>
                                            <div className="flex items-center gap-3 text-emerald-400">
                                                <div className="w-6 h-6 rounded-full bg-emerald-500/20 flex items-center justify-center">
                                                    <CheckCircleOutlinedIcon sx={{ fontSize: '0.9rem' }} />
                                                </div>
                                                <span className="font-medium">Solved</span>
                                            </div>
                                            <div className="flex items-center gap-3 text-rose-400">
                                                <div className="w-6 h-6 rounded-full bg-rose-500/20 flex items-center justify-center">
                                                    <CloseIcon sx={{ fontSize: '0.9rem' }} />
                                                </div>
                                                <span className="font-medium">Wrong</span>
                                            </div>
                                            <div className="flex items-center gap-3 text-violet-400">
                                                <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center">
                                                    <BookmarkIcon sx={{ fontSize: '0.8rem' }} />
                                                </div>
                                                <span className="font-medium">Saved</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div>Question</div>
                                <div className="hidden md:block text-center">Topic</div>
                                <div className="text-center">Difficulty</div>
                                <div className="text-center">Year</div>
                            </div>

                            <div className="divide-y divide-[#1f1f1f]/50">
                                {error && !loading ? (
                                    <div role="alert" className="px-4 py-20 text-center sm:px-8 text-neutral-300">
                                        {error} <button className="ml-2 text-amber-400 underline" onClick={() => { setLoading(true); setRefresh(value => value + 1); }}>Retry</button>
                                    </div>
                                ) : loading ? (
                                    Array.from({ length: 8 }).map((_, i) => (
                                        <div key={i} className="grid grid-cols-1 md:grid-cols-[50px_50px_1fr_160px_110px_70px] gap-3 px-5 py-4 animate-pulse">
                                            <div className="hidden md:flex justify-center"><div className="w-5 h-5 bg-neutral-800 rounded-full"></div></div>
                                            <div className="hidden md:flex justify-center"><div className="w-5 h-5 bg-neutral-800 rounded-full"></div></div>
                                            <div><div className="h-4 bg-neutral-800 rounded w-3/4"></div></div>
                                            <div className="hidden md:block justify-center"><div className="h-4 bg-neutral-800 rounded w-1/2"></div></div>
                                            <div className="hidden md:flex justify-center"><div className="h-5 bg-neutral-800 rounded w-14"></div></div>
                                            <div className="hidden md:flex justify-center"><div className="h-4 bg-neutral-800 rounded w-10"></div></div>
                                        </div>
                                    ))
                                ) : questions.length === 0 ? (
                                    <div className="px-4 py-20 text-center sm:px-8">
                                        <div className="w-16 h-16 mx-auto mb-6 bg-[#1f1f1f]/50 rounded-[24px] flex items-center justify-center border border-[#2b2b2b]/50">
                                            <DocumentIcon sx={{ fontSize: '2rem' }} className="text-neutral-600" />
                                        </div>
                                        <h3 className="text-xl font-bold text-neutral-200 mb-2">No Questions Found</h3>

                                        <div className="max-w-md mx-auto mt-6 bg-[#1f1f1f] rounded-[24px] border border-[#2b2b2b] p-6 text-left">
                                            <p className="text-neutral-400 text-sm mb-4 font-medium">Current Filters:</p>
                                            <ul className="space-y-2 mb-6">
                                                <li className="flex items-center justify-between text-sm">
                                                    <span className="text-neutral-500">Section</span>
                                                    <span className="text-neutral-300 font-medium">{activeSection === 'QUANT' ? 'Quantitative Aptitude' : 'Reasoning'}</span>
                                                </li>
                                                <li className="flex items-center justify-between text-sm">
                                                    <span className="text-neutral-500">Topic</span>
                                                    <span className="text-neutral-300 font-medium">{activeTopic}</span>
                                                </li>
                                                <li className="flex items-center justify-between text-sm">
                                                    <span className="text-neutral-500">Difficulty</span>
                                                    <span className="text-neutral-300 font-medium">{difficulty}</span>
                                                </li>
                                                <li className="flex items-center justify-between text-sm">
                                                    <span className="text-neutral-500">Year</span>
                                                    <span className="text-neutral-300 font-medium">{yearFilter}</span>
                                                </li>
                                                <li className="flex items-center justify-between text-sm">
                                                    <span className="text-neutral-500">Status</span>
                                                    <span className="text-neutral-300 font-medium">{statusFilter}</span>
                                                </li>
                                            </ul>

                                            <div className="space-y-3">
                                                <p className="text-neutral-400 text-sm font-medium">Suggestions:</p>
                                                <button
                                                    onClick={() => change('section', [activeSection === 'QUANT' ? 'REASONING' : 'QUANT'])}
                                                    className="w-full text-left px-3 py-2 text-sm text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors flex items-center gap-2"
                                                >
                                                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                                                    Switch to {activeSection === 'QUANT' ? 'Reasoning' : 'Quantitative Aptitude'}
                                                </button>
                                                <button
                                                    onClick={() => { setTopicDropdownOpen(true); topicDropdownRef.current?.scrollIntoView({ block: 'nearest' }); }}
                                                    className="w-full text-left px-3 py-2 text-sm text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors flex items-center gap-2"
                                                >
                                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                                    Select a different topic
                                                </button>
                                            </div>

                                            <button
                                                onClick={clearAllFilters}
                                                className="w-full mt-6 py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-black font-bold text-sm rounded-lg transition-colors shadow-lg shadow-amber-500/10"
                                            >
                                                Clear All Filters
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    questions.map((q, index) => {
                                        const globalIndex = startItem + index;
                                        const guest = user || authLoading ? null : guestProgress(q.id);
                                        const status = guest === 'skipped' ? 'skipped' : guest ? guest.is_correct ? 'correct' : 'wrong' : q.status;
                                        const isCorrect = status === 'correct';
                                        const isWrong = status === 'wrong';
                                        const isBookmarked = q.bookmarked;
                                        const title = q.title.replaceAll('[IMAGE]', ' [Diagram] ').trim() || 'Diagram question';

                                        return (
                                            <Link
                                                href={'/problems/' + q.slug + '?' + linkParams.toString()}
                                                key={q.id}
                                                className="block hover:bg-neutral-800/30 transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500"
                                            >
                                                <div className="grid grid-cols-1 md:grid-cols-[50px_50px_1fr_160px_110px_70px] gap-3 md:gap-4 px-5 py-4 items-center">
                                                    <div className="hidden md:block text-center text-base text-neutral-500 font-mono">
                                                        {q.questionNumber ?? globalIndex}
                                                    </div>

                                                    <div className="flex items-center gap-2 md:justify-center">
                                                        <div className="relative hidden md:flex">
                                                            {isCorrect ? (
                                                                <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center" aria-label="Solved">
                                                                    <CheckCircleOutlinedIcon sx={{ fontSize: '1rem' }} />
                                                                </div>
                                                            ) : isWrong ? (
                                                                <div className="w-6 h-6 rounded-full bg-rose-500/20 text-rose-500 flex items-center justify-center" aria-label="Incorrect">
                                                                    <CloseIcon sx={{ fontSize: '1rem' }} />
                                                                </div>
                                                            ) : isBookmarked ? (
                                                                <div className="w-6 h-6 rounded-full bg-violet-500/20 text-violet-500 flex items-center justify-center" aria-label="Bookmarked">
                                                                    <BookmarkIcon sx={{ fontSize: '0.9rem' }} />
                                                                </div>
                                                            ) : status === 'skipped' ? (
                                                                <span className="text-neutral-500" aria-label="Skipped">–</span>
                                                            ) : (
                                                                <div aria-label="Unattempted" className="w-6 h-6 rounded-full border-2 border-neutral-700 text-neutral-700 flex items-center justify-center">
                                                                    <div className="w-1.5 h-1.5 rounded-full bg-current opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                                                </div>
                                                            )}
                                                            {isBookmarked && (isCorrect || isWrong) && (
                                                                <BookmarkIcon sx={{ fontSize: '0.75rem' }} className="absolute -right-1 -top-1 text-violet-400" aria-label="Bookmarked" />
                                                            )}
                                                        </div>
                                                        <div className="md:hidden flex items-center justify-between w-full mb-1">
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-neutral-500 font-mono text-sm font-medium">#{q.questionNumber ?? globalIndex}</span>
                                                                {isCorrect ? (
                                                                    <span className="text-xs text-emerald-500 font-medium flex items-center gap-1">
                                                                        <CheckCircleOutlinedIcon sx={{ fontSize: '0.9rem' }} /> Solved
                                                                    </span>
                                                                ) : isWrong ? (
                                                                    <span className="text-xs text-rose-500 font-medium flex items-center gap-1">
                                                                        <CloseIcon sx={{ fontSize: '0.9rem' }} /> Attempted
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-xs text-neutral-500 font-medium">{status === 'skipped' ? 'Skipped' : 'Unattempted'}</span>
                                                                )}
                                                            </div>
                                                            {isBookmarked && <BookmarkIcon sx={{ fontSize: '1rem' }} className="text-amber-500" />}
                                                        </div>
                                                    </div>

                                                    <div className="relative group/title min-w-0">
                                                        <div className="flex flex-col">
                                                            <div className="line-clamp-2 text-base font-medium text-neutral-200 transition-colors group-hover:text-white md:block md:truncate">
                                                                <MathText>{title}</MathText>
                                                            </div>
                                                            <div className="flex items-center gap-2 mt-2 md:hidden">
                                                                <span className="text-[10px] text-neutral-400 bg-neutral-800 px-1.5 py-0.5 rounded border border-neutral-700">
                                                                    {q.topic || getTopicName(q.pattern)}
                                                                </span>
                                                                <span className={`text-[11px] px-2 py-0.5 rounded uppercase font-bold ${q.difficulty === 'EASY' ? 'text-emerald-500 bg-emerald-500/10' : q.difficulty === 'MEDIUM' ? 'text-amber-500 bg-amber-500/10' : 'text-rose-500 bg-rose-500/10'}`}>
                                                                    {q.difficulty}
                                                                </span>
                                                                <span className="text-[10px] text-neutral-500">
                                                                    {q.year}
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <div className={`absolute left-0 ${index < 3 ? 'top-full mt-2' : 'bottom-full mb-2'} hidden md:group-hover/title:block w-max max-w-[400px] lg:max-w-[600px] p-4 bg-neutral-900/95 backdrop-blur-sm text-sm font-medium text-neutral-200 rounded-xl shadow-[0_0_40px_rgba(0,0,0,0.6)] ring-1 ring-white/10 border border-neutral-700/50 z-[100] pointer-events-none whitespace-normal leading-relaxed`}>
                                                            <MathText>{title}</MathText>
                                                        </div>
                                                    </div>

                                                    <div className="hidden md:flex items-center justify-center">
                                                        <span className="text-sm text-neutral-400 truncate">
                                                            {q.topic || getTopicName(q.pattern)}
                                                        </span>
                                                    </div>

                                                    <div className="hidden md:flex justify-center">
                                                        <span className={`px-3 py-1.5 rounded-full text-xs uppercase font-bold tracking-wide
                                                            ${q.difficulty === 'EASY' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' :
                                                                q.difficulty === 'MEDIUM' ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' :
                                                                    'bg-rose-500/10 text-rose-500 border border-rose-500/20'}`}>
                                                            {q.difficulty}
                                                        </span>
                                                    </div>

                                                    <div className="hidden md:flex justify-center">
                                                        <span className="text-sm text-neutral-400 font-medium bg-neutral-800/50 px-2.5 py-1 rounded">
                                                            {q.year}
                                                        </span>
                                                    </div>
                                                </div>
                                            </Link>
                                        );
                                    })
                                )}
                            </div>

                            {!loading && !error && pagination.total > 0 && pagination.totalPages > 1 && (
                                <nav aria-label="Question pages" className="p-3 sm:p-4 border-t border-[#1f1f1f] flex flex-col sm:flex-row items-center justify-between gap-4">
                                    <p className="text-xs text-neutral-500 font-medium">
                                        Showing <span className="text-neutral-300 font-bold">{startItem}</span> to <span className="text-neutral-300 font-bold">{endItem}</span> of <span className="text-neutral-300 font-bold">{pagination.total}</span> questions
                                    </p>

                                    <div className="flex max-w-full items-center gap-1 overflow-x-auto sm:gap-2">
                                        <button
                                            onClick={() => updatePage(pagination.page - 1)}
                                            disabled={pagination.page === 1}
                                            aria-label="Previous page"
                                            className="p-2 rounded-xl border border-[#1f1f1f] text-neutral-400 hover:text-white hover:bg-[#1f1f1f] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                                        >
                                            <ChevronLeftIcon sx={{ fontSize: '1.2rem' }} />
                                        </button>

                                        <div className="flex items-center gap-1">
                                            {getPageNumbers().map((p, i) => (
                                                p === '...' ? (
                                                    <span key={i} className="px-0.5 sm:px-2 text-neutral-600 text-sm">...</span>
                                                ) : (
                                                    <button
                                                        key={i}
                                                        onClick={() => updatePage(p as number)}
                                                        aria-current={pagination.page === p ? 'page' : undefined}
                                                        className={`w-7 h-9 sm:w-9 flex items-center justify-center rounded-xl text-sm font-bold transition-all ${pagination.page === p
                                                            ? accentColor === 'amber'
                                                                ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20'
                                                                : 'bg-violet-500 text-white shadow-lg shadow-violet-500/20'
                                                            : 'text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200 border border-transparent hover:border-neutral-800'
                                                            }`}
                                                    >
                                                        {p}
                                                    </button>
                                                )
                                            ))}
                                        </div>

                                        <button
                                            onClick={() => updatePage(pagination.page + 1)}
                                            disabled={pagination.page === pagination.totalPages}
                                            aria-label="Next page"
                                            className="p-2 rounded-xl border border-[#1f1f1f] text-neutral-400 hover:text-white hover:bg-[#1f1f1f] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                                        >
                                            <ChevronRightIcon sx={{ fontSize: '1.2rem' }} />
                                        </button>
                                    </div>
                                </nav>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </main>
    );
}

export default function ProblemsPage() {
    return (
        <>
            <Header activePage="problems" />
            <Suspense fallback={
                <div className="min-h-screen bg-[#0f0f0f] flex items-center justify-center">
                    <div className="text-neutral-400">Loading...</div>
                </div>
            }>
                <ProblemsPageContent />
            </Suspense>
        </>
    );
}
