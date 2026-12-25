'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import { useAuth } from '@/contexts/AuthContext';
import { practiceFetch } from '@/lib/practice-browser';

const field = 'mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm';
const card = 'space-y-3 rounded-xl border border-border bg-card p-4 sm:p-6';
const control = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50';
const headers = { 'Content-Type': 'application/json' };

export default function SettingsPage() {
    const router = useRouter();
    const { user, loading, refreshUser } = useAuth();
    const [busy, setBusy] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [action, setAction] = useState<'download' | 'delete'>();
    const [confirmation, setConfirmation] = useState('');
    const [accountError, setAccountError] = useState('');
    const currentYear = new Date().getFullYear();

    async function save(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        setBusy('preferences');
        setMessage('');
        setError('');
        const form = new FormData(event.currentTarget);
        try {
            await practiceFetch('/api/user/settings', {
                method: 'PUT', headers, body: JSON.stringify({
                    dailyQuantGoal: Number(form.get('quant')),
                    dailyReasoningGoal: Number(form.get('reasoning')),
                    targetYear: Number(form.get('year')),
                }),
            });
            await refreshUser();
            setMessage('Preferences saved.');
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Could not save settings.');
        } finally { setBusy(''); }
    }

    function choose(value?: 'download' | 'delete') {
        setAction(value);
        setAccountError('');
        setConfirmation('');
    }

    async function manageData(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || !action) return;
        const form = event.currentTarget;
        const currentPassword = new FormData(form).get('currentPassword');
        setBusy(action);
        setAccountError('');
        try {
            const response = await fetch('/api/user/account', {
                method: action === 'delete' ? 'DELETE' : 'POST',
                headers,
                body: JSON.stringify({ currentPassword, confirm: confirmation }),
            });
            if (!response.ok) {
                const data = await response.json();
                throw new Error(data.error || 'The request could not be completed.');
            }
            form.reset();
            if (action === 'delete') {
                await refreshUser();
                router.replace('/');
                router.refresh();
            } else {
                const url = URL.createObjectURL(await response.blob());
                const link = document.createElement('a');
                link.href = url;
                link.download = 'prepleague-data.json';
                document.body.appendChild(link);
                link.click();
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                choose();
                setMessage('Your data download is ready.');
            }
        } catch (error) {
            setAccountError(error instanceof Error ? error.message : 'The request could not be completed.');
        } finally { setBusy(''); }
    }

    return <>
        <Header activePage="dashboard" />
        <main className="mx-auto max-w-4xl space-y-4 px-4 py-8 sm:px-7">
            <h1 className="text-3xl font-bold">Settings</h1>
            {loading ? <p className="text-sm text-muted-foreground">Loading settings…</p>
                : !user ? <Link href="/login" className="text-amber-400">Sign in to manage settings</Link>
                : <>
                    {message && <p role="status" className="rounded-lg border border-emerald-500/30 p-3 text-sm text-emerald-400">{message}</p>}
                    <form id="study-preferences" onSubmit={save} className={`${card} scroll-mt-20`}>
                        <h2 className="text-xl font-semibold">Study preferences</h2>
                        <div className="grid gap-4 sm:grid-cols-3">
                            <label className="text-sm">Daily Quant goal<input name="quant" type="number" required min={5} max={100} defaultValue={user.dailyQuantGoal} className={field} /></label>
                            <label className="text-sm">Daily Reasoning goal<input name="reasoning" type="number" required min={5} max={100} defaultValue={user.dailyReasoningGoal} className={field} /></label>
                            <label className="text-sm">Target year<input name="year" type="number" required min={currentYear} max={currentYear + 5} defaultValue={Math.max(currentYear, user.targetYear)} className={field} /></label>
                        </div>
                        {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
                        <button disabled={Boolean(busy)} className="min-h-11 rounded-lg bg-amber-500 px-4 text-sm font-semibold text-neutral-950 disabled:opacity-50">{busy === 'preferences' ? 'Saving…' : 'Save preferences'}</button>
                    </form>
                    <section className={card}>
                        <h2 className="text-xl font-semibold">Account</h2>
                        <p className="text-sm text-muted-foreground">{user.email}</p>
                        <Link href="/profile" className="text-sm text-amber-400 hover:underline">Edit profile, photo or password</Link>
                    </section>
                    <section className={card}>
                        <h2 className="text-xl font-semibold">Account data</h2>
                        <div className="flex flex-wrap gap-2">
                            <button type="button" className={control} disabled={Boolean(busy)} onClick={() => choose('download')}>Download my data</button>
                            <button type="button" className={control + ' text-rose-400'} disabled={Boolean(busy)} onClick={() => choose('delete')}>Delete my account</button>
                        </div>
                        {action && <form key={action} onSubmit={manageData} className="grid max-w-md gap-3 rounded-lg border border-border p-3">
                            {action === 'delete' && <>
                                <p className="text-sm">This permanently deletes your account, attempts, sprint history, and saved study materials.</p>
                                <label className="text-sm">Type DELETE to confirm<input value={confirmation} onChange={event => setConfirmation(event.target.value)} required className={field} autoComplete="off" /></label>
                            </>}
                            <label className="text-sm">Current password<input name="currentPassword" type="password" required maxLength={128} autoComplete="current-password" className={field} /></label>
                            {accountError && <p role="alert" className="text-sm text-rose-400">{accountError}</p>}
                            <div className="flex flex-wrap gap-2">
                                <button className={control + (action === 'delete' ? ' text-rose-400' : ' text-amber-400')} disabled={Boolean(busy) || (action === 'delete' && confirmation !== 'DELETE')}>
                                    {busy === action ? 'Working…' : action === 'delete' ? 'Permanently delete account' : 'Download JSON'}
                                </button>
                                <button type="button" className={control} disabled={Boolean(busy)} onClick={() => choose()}>Cancel</button>
                            </div>
                        </form>}
                    </section>
                </>}
        </main>
    </>;
}
