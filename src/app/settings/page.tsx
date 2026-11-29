'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
export default function SettingsPage() {
    const { user, loading, refreshUser } = useAuth();
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    async function save(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault(); setBusy(true); setMessage(''); setError('');
        const form = new FormData(event.currentTarget);
        try {
            const res = await fetch('/api/user/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dailyQuantGoal: Number(form.get('quant')), dailyReasoningGoal: Number(form.get('reasoning')), targetYear: Number(form.get('year')) }) });
            const body = await res.json();
            if (!res.ok) throw new Error(body.error || 'Could not save settings');
            await refreshUser(); setMessage('Preferences saved.');
        } catch (error) { setError(error instanceof Error ? error.message : 'Could not save settings'); }
        finally { setBusy(false); }
    }
    if (loading) return <main className="p-8 text-white">Loading settings…</main>;
    if (!user) return <main className="p-8 text-white"><Link href="/login">Sign in to manage your settings</Link></main>;
    return <main className="min-h-screen bg-[#0f0f0f] text-white p-6"><div className="max-w-4xl mx-auto space-y-6">
        <h1 className="text-3xl font-bold">Settings</h1>
        <form onSubmit={save} className="bg-[#191919] border border-neutral-800 rounded-2xl p-6 space-y-4">
            <h2 className="text-xl font-semibold">Study preferences</h2>
            <div className="grid gap-4 sm:grid-cols-3">
                <label>Daily Quant goal<input name="quant" type="number" required min={5} max={100} defaultValue={user.dailyQuantGoal} className="block w-full bg-neutral-900 rounded-lg p-3 mt-2" /></label>
                <label>Daily Reasoning goal<input name="reasoning" type="number" required min={5} max={100} defaultValue={user.dailyReasoningGoal} className="block w-full bg-neutral-900 rounded-lg p-3 mt-2" /></label>
                <label>Target year<input name="year" type="number" required min={new Date().getFullYear()} max={new Date().getFullYear() + 5} defaultValue={Math.max(new Date().getFullYear(), user.targetYear)} className="block w-full bg-neutral-900 rounded-lg p-3 mt-2" /></label>
            </div>
            {message && <p role="status" className="text-emerald-400">{message}</p>}{error && <p role="alert" className="text-rose-400">{error}</p>}
            <button disabled={busy} className="bg-amber-500 text-black px-5 py-3 rounded-xl disabled:opacity-50">{busy ? 'Saving…' : 'Save preferences'}</button>
        </form>
        <section className="bg-[#191919] border border-neutral-800 rounded-2xl p-6 space-y-3"><h2 className="text-xl font-semibold">Account and security</h2><p>{user.email}</p><Link href="/profile" className="text-amber-400">Edit profile, avatar or password</Link></section>
    </div></main>;
}
