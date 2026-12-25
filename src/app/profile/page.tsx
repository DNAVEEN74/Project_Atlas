'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import Header from '@/components/layout/Header';
import { useAuth } from '@/contexts/AuthContext';
import { practiceFetch } from '@/lib/practice-browser';

const input = 'block min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground';
const button = 'inline-flex min-h-11 items-center rounded-lg bg-amber-500 px-4 text-sm font-semibold text-neutral-950 hover:bg-amber-400 disabled:opacity-50';

export default function ProfilePage() {
    const { user, loading, refreshUser } = useAuth();
    const [active, setActive] = useState('');
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');

    async function update(kind: string, url: string, init: RequestInit) {
        if (active) return false;
        setActive(kind);
        setNotice('');
        setError('');
        try {
            await practiceFetch(url, init);
            if (kind === 'profile' || kind === 'avatar') await refreshUser();
            setNotice(kind === 'profile' ? 'Profile saved.' : kind === 'avatar' ? 'Profile photo updated.' : 'Password changed.');
            return true;
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Unable to save changes.');
            return false;
        } finally { setActive(''); }
    }

    return <>
        <Header activePage="dashboard" />
        <main className="mx-auto max-w-3xl px-4 py-8 sm:px-7">
            <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-3xl font-bold">Profile</h1>
                <Link href="/settings" className="text-sm text-amber-400 hover:underline">Settings</Link>
            </header>
            {loading ? <p className="text-sm text-muted-foreground">Loading profile…</p>
                : !user ? <Link href="/login" className="text-amber-400">Sign in to edit your profile</Link>
                : <div className="grid gap-4">
                    {notice && <p role="status" className="rounded-lg border border-emerald-500/30 p-3 text-sm text-emerald-400">{notice}</p>}
                    {error && <p role="alert" className="rounded-lg border border-rose-500/30 p-3 text-sm text-rose-400">{error}</p>}
                    <section className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-6" aria-labelledby="profile-info">
                        <h2 id="profile-info" className="text-xl font-semibold">Personal information</h2>
                        <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
                            event.preventDefault();
                            void update('avatar', '/api/user/upload-avatar', { method: 'POST', body: new FormData(event.currentTarget) });
                        }}>
                            {user.avatar_url ? <Image unoptimized src={user.avatar_url} alt="Profile photo" width={56} height={56} className="h-14 w-14 rounded-full object-cover" />
                                : <div aria-hidden="true" className="grid h-14 w-14 place-items-center rounded-full bg-muted text-xl font-bold">{user.name.slice(0, 1).toUpperCase()}</div>}
                            <label className="grid gap-1 text-sm">Profile photo
                                <input type="file" name="file" accept="image/png,image/jpeg,image/webp,image/gif" required className="max-w-full text-xs text-muted-foreground" />
                            </label>
                            <button className={button} disabled={Boolean(active)}>{active === 'avatar' ? 'Uploading…' : 'Upload photo'}</button>
                        </form>
                        <form className="grid max-w-sm gap-3" onSubmit={event => {
                            event.preventDefault();
                            const name = new FormData(event.currentTarget).get('name');
                            void update('profile', '/api/user/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
                        }}>
                            <label className="grid gap-1 text-sm">Name<input name="name" key={user.name} defaultValue={user.name} className={input} maxLength={100} required autoComplete="name" /></label>
                            <p className="text-sm text-muted-foreground">Email · {user.email}</p>
                            <button className={button + ' w-fit'} disabled={Boolean(active)}>{active === 'profile' ? 'Saving…' : 'Save profile'}</button>
                        </form>
                    </section>
                    <section aria-labelledby="change-password" className="rounded-xl border border-border bg-card p-4 sm:p-6">
                        <h2 id="change-password" className="mb-3 text-xl font-semibold">Change password</h2>
                        <form className="grid max-w-sm gap-3" onSubmit={async event => {
                            event.preventDefault();
                            const form = event.currentTarget;
                            const data = new FormData(form);
                            if (data.get('newPassword') !== data.get('confirmPassword')) {
                                setNotice('');
                                setError('New passwords must match.');
                                return;
                            }
                            const saved = await update('password', '/api/auth/change-password', {
                                method: 'POST', headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ currentPassword: data.get('currentPassword'), newPassword: data.get('newPassword') }),
                            });
                            if (saved) form.reset();
                        }}>
                            <label className="grid gap-1 text-sm">Current password<input name="currentPassword" type="password" className={input} autoComplete="current-password" required maxLength={128} /></label>
                            <label className="grid gap-1 text-sm">New password<input name="newPassword" type="password" className={input} autoComplete="new-password" required minLength={6} maxLength={72} /></label>
                            <label className="grid gap-1 text-sm">Confirm new password<input name="confirmPassword" type="password" className={input} autoComplete="new-password" required minLength={6} maxLength={72} /></label>
                            <button className={button + ' w-fit'} disabled={Boolean(active)}>{active === 'password' ? 'Updating…' : 'Update password'}</button>
                        </form>
                    </section>
                </div>}
        </main>
    </>;
}
