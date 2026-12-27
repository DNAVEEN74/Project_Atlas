'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { MathText } from '@/components/ui/MathText';
import { BookmarkIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, DeleteIcon } from '@/components/icons';
import { useAuth } from '@/contexts/AuthContext';
import Header from '@/components/layout/Header';
import { practiceFetch } from '@/lib/practice-browser';
import type { StudyCollectionItem, StudyListItem, StudyView } from '@/lib/study';
import { getTopicName } from '@/lib/topicMapping';

type StudyList = { data: StudyListItem[]; total: number; page: number; pages: number; collections: StudyCollectionItem[] };
const pageSize = 20;
const difficultyFilters = [
    { id: '', label: 'All' }, { id: 'EASY', label: 'Easy' }, { id: 'MEDIUM', label: 'Medium' }, { id: 'HARD', label: 'Hard' },
];

function bookmarkDifficulty(params: URLSearchParams) {
    return difficultyFilters.find(filter => filter.id === params.get('difficulty'))?.id || '';
}

const views: { id: StudyView; name: string }[] = [
    { id: 'bookmarks', name: 'Bookmarks' }, { id: 'notes', name: 'Personal notes' },
    { id: 'due', name: 'Due now' }, { id: 'revision', name: 'Revision list' },
    { id: 'mistakes', name: 'Mistakes' },
];
const control = 'inline-flex min-h-10 items-center gap-2 rounded-full border border-[#2b2b2b] bg-[#141414] px-4 py-2 text-sm text-[#CAC4D0] hover:bg-[#1f1f1f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50';
const step = 'rounded-full p-2 text-[#CAC4D0] transition-colors hover:bg-[#1f1f1f] hover:text-[#FFB951]';
const metadata = 'rounded-full border border-[#2b2b2b] bg-[#0a0a0a] px-3 py-1';

function StudyLibrary() {
    const params = useSearchParams();
    const router = useRouter();
    const { user, loading, refreshUser } = useAuth();
    const view = params.get('view') || 'bookmarks';
    const collection = params.get('collection');
    const difficulty = bookmarkDifficulty(params);
    const query = params.toString();
    const [list, setList] = useState<StudyList>();
    const [loaded, setLoaded] = useState<string>();
    const [removingId, setRemovingId] = useState('');
    const [name, setName] = useState('');
    const [renaming, setRenaming] = useState(false);
    const [deletePending, setDeletePending] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [mutationError, setMutationError] = useState('');
    const [reload, setReload] = useState(0);

    const userId = user?.id;
    useEffect(() => {
        if (!userId) return;
        const controller = new AbortController();
        practiceFetch<StudyList>('/api/study?' + query, { signal: controller.signal })
            .then(data => { setList(data); setError(''); setLoaded(userId + ':' + query + ':' + reload); })
            .catch(error => { if (!controller.signal.aborted) { setError(error.message); setLoaded(userId + ':' + query + ':' + reload); } });
        return () => controller.abort();
    }, [query, reload, userId]);

    async function collectionAction(action: string) {
        if (saving) return;
        setSaving(true);
        setMutationError('');
        try {
            await practiceFetch('/api/study', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, name, collectionId: collection }),
            });
            setName('');
            setRenaming(false);
            setDeletePending(false);
            if (action === 'deleteCollection') router.replace('/bookmarks');
            setReload(value => value + 1);
        } catch (error) {
            setMutationError(error instanceof Error ? error.message : 'Could not update the collection.');
        } finally {
            setSaving(false);
        }
    }


    async function removeBookmark(questionId: string) {
        if (removingId || !window.confirm('Are you sure you want to remove this bookmark?')) return;
        setRemovingId(questionId);
        setMutationError('');
        try {
            await practiceFetch('/api/study', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'bookmark', questionId, add: false }),
            });
            setReload(value => value + 1);
            await refreshUser();
        } catch (reason) {
            setMutationError(reason instanceof Error ? reason.message : 'Could not remove the bookmark.');
        } finally { setRemovingId(''); }
    }

    const currentCollection = list?.collections.find(item => item.id === collection);
    const heading = currentCollection?.name || views.find(item => item.id === view)?.name || 'Collection';
    const page = list?.page || 1;
    const pending = loaded !== userId + ':' + query + ':' + reload;
    const pageLink = (destination: number) => {
        const next = new URLSearchParams(query);
        next.set('page', String(destination));
        return '/bookmarks?' + next.toString();
    };

    return <main className="mx-auto max-w-5xl px-6 py-10">
        <header className="mb-8">
            <Link href="/dashboard" className="-ml-3 mb-4 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[#CAC4D0] transition-colors hover:bg-[#1f1f1f] hover:text-[#E6E1E5]">
                <ChevronLeftIcon sx={{ fontSize: '1.25rem' }} />
                <span className="text-sm font-medium tracking-wide">Back to Dashboard</span>
            </Link>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="flex items-center gap-4 text-4xl font-medium tracking-tight text-[#E6E1E5] md:text-5xl"><BookmarkIcon className="h-10 w-10 shrink-0 text-[#FFB951]" />{view === 'bookmarks' ? 'Saved Bookmarks' : heading}</h1>
                <Link href="/submissions" className={control}>Attempt history</Link>
            </div>
        </header>
        {loading ? <StudyLoading /> : !user ? <p><Link href={'/login?redirect=' + encodeURIComponent('/bookmarks' + (query ? '?' + query : ''))} className="text-[#FFB951] underline">Sign in</Link> to see your study lists.</p> : <>
        <nav aria-label="Study lists" className="mb-5 flex flex-wrap gap-2">
            {views.map(item => <Link key={item.id} href={item.id === 'bookmarks' ? '/bookmarks' : '/bookmarks?view=' + item.id}
                aria-current={view === item.id ? 'page' : undefined} className={control + (view === item.id ? ' border-[#4A4458] bg-[#4A4458] text-[#E8DEF8]' : '')}>{item.name}</Link>)}
        </nav>
        <details open={view === 'collection' || undefined} className="mb-8 rounded-[24px] border border-[#1f1f1f] bg-[#141414] px-5 py-3">
            <summary className="cursor-pointer text-sm font-semibold text-[#E6E1E5]">Collections</summary>
            <div className="pt-4">

                <nav aria-label="Your collections" className="mb-4 flex flex-wrap gap-2">
                    {list?.collections.map(item => <Link key={item.id} href={'/bookmarks?view=collection&collection=' + item.id}
                        aria-current={item.id === collection ? 'page' : undefined} className={control + ' justify-between' + (item.id === collection ? ' border-amber-500/50 text-amber-400' : '')}>
                        <span className="truncate">{item.name}</span><span className="text-xs text-muted-foreground">{item.size}</span>
                    </Link>)}
                </nav>
                <form className="grid max-w-sm gap-2" onSubmit={event => { event.preventDefault(); void collectionAction(renaming ? 'renameCollection' : 'createCollection'); }}>
                    <label htmlFor="collection-name" className="text-sm font-medium">{renaming ? 'Rename collection' : 'New collection'}</label>
                    <input id="collection-name" maxLength={80} value={name} onChange={event => setName(event.target.value)} className={control + ' min-w-0'} />
                    <button disabled={saving || !name.trim()} className={control + ' justify-center'}>{renaming ? 'Save name' : 'Create collection'}</button>
                    {renaming && <button type="button" onClick={() => { setRenaming(false); setName(''); }} className={control + ' justify-center'}>Cancel</button>}
                </form>
                {view === 'collection' && currentCollection && <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={control} disabled={saving} onClick={() => { setRenaming(true); setDeletePending(false); setName(currentCollection.name); }}>Rename</button>
                    <button type="button" className={control} disabled={saving} onClick={() => { setDeletePending(true); setRenaming(false); setName(''); }}>Delete</button>
                    {deletePending && <div role="alert" className="w-full rounded-lg border border-rose-500/30 p-2 text-sm">
                        <p className="mb-2">Delete {currentCollection.name}?</p>
                        <div className="flex gap-2">
                            <button type="button" className={control + ' text-rose-400'} disabled={saving} onClick={() => void collectionAction('deleteCollection')}>Delete</button>
                            <button type="button" className={control} onClick={() => setDeletePending(false)}>Cancel</button>
                        </div>
                    </div>}
                </div>}
                {view !== 'bookmarks' && mutationError && <p role="alert" className="mt-3 text-sm text-rose-400">{mutationError}</p>}
            </div>
        </details>

        {view === 'bookmarks' && <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <nav aria-label="Bookmark difficulty" className="flex flex-wrap items-center gap-3">
                {difficultyFilters.map(filter => <Link key={filter.id} href={filter.id ? '/bookmarks?difficulty=' + filter.id : '/bookmarks'}
                    aria-current={difficulty === filter.id ? 'page' : undefined}
                    className={'inline-flex h-8 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors ' + (difficulty === filter.id ? 'border-transparent bg-[#4A4458] text-[#E8DEF8]' : 'border-[#938F99] text-[#CAC4D0] hover:border-[#CAC4D0] hover:bg-[#1f1f1f]')}>
                    {difficulty === filter.id && <CheckIcon className="h-4 w-4" />}{filter.label}
                </Link>)}
            </nav>
            {!pending && !error && list && <p className="rounded-full bg-[#141414] px-4 py-2 text-sm font-medium text-[#CAC4D0]">{list.total} total</p>}
        </div>}

        <section aria-label={heading} aria-busy={pending} className="min-w-0">
            {view === 'bookmarks' && mutationError && <p role="alert" className="mb-4 text-sm text-rose-400">{mutationError}</p>}
            {pending ? <StudyLoading />
                : error ? <p role="alert" className="rounded-[24px] bg-[#141414] p-6 text-sm text-rose-400">{error} <button type="button" onClick={() => setReload(value => value + 1)} className="underline">Retry</button></p>
                : !list?.data.length ? <div className="rounded-[24px] bg-[#141414] px-8 py-20 text-center">
                    <BookmarkIcon className="mx-auto mb-4 h-16 w-16 text-[#938F99] opacity-50" />
                    <h2 className="mb-2 text-xl font-medium text-[#E6E1E5]">{view === 'bookmarks' ? difficulty ? 'No matches found' : 'No saved bookmarks' : 'No questions'}</h2>
                    <p className="text-[#CAC4D0]">{view === 'bookmarks' ? difficulty ? 'Try selecting a different difficulty filter.' : 'Questions you bookmark will appear here.' : view === 'mistakes' ? 'No mistakes to revisit.' : view === 'due' ? 'No questions are due.' : 'There are no questions in this list.'}</p>
                </div>
                : <ul className="space-y-4">
                    {list.data.map(item => {
                        const linkParams = new URLSearchParams({ section: item.subject, study: view });
                        if (collection) linkParams.set('collection', collection);
                        if (['due', 'revision', 'mistakes'].includes(view)) linkParams.set('review', '1');
                        const difficultyColor = item.difficulty === 'EASY' ? 'bg-[#143224] text-[#6DD58C]' : item.difficulty === 'MEDIUM' ? 'bg-[#594100] text-[#FFB951]' : 'bg-[#4B191D] text-[#FFB4AB]';
                        const source = [item.source?.exam, item.source?.year].filter(Boolean).join(' ');
                        return <li key={item.id} className="relative rounded-[24px] bg-[#141414] transition-colors hover:bg-[#1f1f1f]">
                            <Link href={'/problems/' + item.slug + '?' + linkParams} className={'group block min-w-0 rounded-[24px] p-6' + (view === 'bookmarks' ? ' pr-16' : '')}>
                                <div className="mb-4 flex flex-wrap items-center gap-2">
                                    <span className={'rounded-full px-3 py-1.5 text-xs font-medium capitalize ' + difficultyColor}>{item.difficulty.toLowerCase()}</span>
                                    <span className="rounded-full bg-[#2b2b2b] px-3 py-1.5 text-xs font-medium capitalize text-[#CAC4D0]">{item.subject.toLowerCase()}</span>
                                </div>
                                <p className="mb-4 line-clamp-2 text-[18px] font-medium leading-relaxed text-[#E6E1E5] transition-colors group-hover:text-[#FFB951]">
                                    {item.number && <span className="mr-2 text-sm text-[#938F99]">#{item.number}</span>}<MathText>{item.text.replaceAll('[IMAGE]', ' [Diagram] ').trim() || 'Diagram question'}</MathText>
                                </p>
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium text-[#938F99]">
                                    <span className={metadata}>{getTopicName(item.pattern) || 'General'}</span>
                                    {source && <span className={metadata}>{source}</span>}
                                    {item.reviewDue && (view === 'due' || view === 'revision') && <time className={metadata} dateTime={item.reviewDue}>Due {new Date(item.reviewDue).toLocaleDateString()}</time>}
                                </div>
                                {view === 'notes' && item.note && <p className="mt-3 line-clamp-2 whitespace-pre-wrap text-sm text-[#CAC4D0]">{item.note}</p>}
                            </Link>
                            {view === 'bookmarks' && <button type="button" onClick={() => void removeBookmark(item.id)} disabled={Boolean(removingId)}
                                className="absolute right-4 top-4 rounded-full p-3 text-[#CAC4D0] transition-colors hover:bg-[#36343B] hover:text-[#FFB4AB] disabled:opacity-50"
                                title="Remove bookmark" aria-label="Remove bookmark">
                                {removingId === item.id ? <span className="block h-6 w-6 animate-spin rounded-full border-2 border-[#FFB951] border-t-transparent" /> : <DeleteIcon sx={{ fontSize: '1.5rem' }} />}
                            </button>}
                        </li>;
                    })}
                </ul>}
            {!pending && !error && list && list.total > 0 && <nav aria-label="Study list pages" className="mt-8 flex flex-col items-center justify-between gap-4 px-2 sm:flex-row">
                <p className="text-sm font-medium text-[#CAC4D0]">Showing <span className="text-[#E6E1E5]">{(page - 1) * pageSize + 1}</span> to <span className="text-[#E6E1E5]">{Math.min(page * pageSize, list.total)}</span> of <span className="text-[#E6E1E5]">{list.total}</span></p>
                <div className="flex items-center gap-2 rounded-full bg-[#141414] p-1">
                    {page > 1 ? <Link href={pageLink(page - 1)} className={step} aria-label="Previous page"><ChevronLeftIcon sx={{ fontSize: '1.5rem' }} /></Link>
                        : <span className={step + ' opacity-40'} aria-hidden="true"><ChevronLeftIcon sx={{ fontSize: '1.5rem' }} /></span>}
                    <span className="px-2 text-sm font-medium text-[#E6E1E5] sm:px-4">Page {page} of {list.pages}</span>
                    {page < list.pages ? <Link href={pageLink(page + 1)} className={step} aria-label="Next page"><ChevronRightIcon sx={{ fontSize: '1.5rem' }} /></Link>
                        : <span className={step + ' opacity-40'} aria-hidden="true"><ChevronRightIcon sx={{ fontSize: '1.5rem' }} /></span>}
                </div>
            </nav>}
        </section>
        </>}
    </main>;
}

function StudyLoading() {
    return <div role="status" className="p-16 text-center">
        <span className="sr-only">Loading study library…</span>
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-[#FFB951] border-t-transparent" />
    </div>;
}

export default function BookmarksPage() {
    const { user } = useAuth();
    return <div className="min-h-screen bg-[#0a0a0a] text-neutral-200">
        <Header activePage="bookmarks" />
        <Suspense fallback={<StudyLoading />}><StudyLibrary key={user?.id} /></Suspense>
    </div>;
}
