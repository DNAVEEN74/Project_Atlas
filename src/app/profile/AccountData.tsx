'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';

type AccountAction = 'download' | 'delete';

const control = 'rounded-full border border-[#2b2b2b] px-4 py-2.5 text-sm font-bold transition-colors hover:bg-[#1f1f1f] disabled:opacity-50';
const field = 'mt-1.5 block w-full rounded-2xl border border-[#2b2b2b] bg-[#0a0a0a] px-4 py-2.5 text-sm text-white outline-none focus:border-amber-500';

export default function AccountData() {
    const router = useRouter();
    const { refreshUser } = useAuth();
    const { success } = useToast();
    const [action, setAction] = useState<AccountAction>();
    const [busy, setBusy] = useState(false);
    const [confirmation, setConfirmation] = useState('');
    const [accountError, setAccountError] = useState('');

    function choose(nextAction?: AccountAction) {
        setAction(nextAction);
        setAccountError('');
        setConfirmation('');
    }

    async function manageData(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || !action || (action === 'delete' && confirmation !== 'DELETE')) return;
        const currentPassword = new FormData(event.currentTarget).get('currentPassword');
        setBusy(true);
        setAccountError('');
        try {
            const response = await fetch('/api/user/account', {
                method: action === 'delete' ? 'DELETE' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ currentPassword, confirm: confirmation }),
            });
            if (!response.ok) {
                const data = await response.json().catch(() => null);
                throw new Error(data?.error || 'The request could not be completed.');
            }

            if (action === 'delete') {
                await refreshUser();
                router.replace('/');
                router.refresh();
                return;
            }

            const url = URL.createObjectURL(await response.blob());
            const link = document.createElement('a');
            link.href = url;
            link.download = 'prepleague-data.json';
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            choose();
            success('Your data download is ready.');
        } catch (error) {
            setAccountError(error instanceof Error ? error.message : 'The request could not be completed.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className="mt-6 rounded-[24px] border border-[#1f1f1f] bg-[#141414] p-6">
            <h2 className="mb-6 text-xs font-bold uppercase tracking-widest text-neutral-500">Account Data</h2>
            <div className="flex flex-wrap gap-3">
                <button type="button" className={control} disabled={busy} onClick={() => choose('download')}>Download my data</button>
                <button type="button" className={`${control} text-rose-400`} disabled={busy} onClick={() => choose('delete')}>Delete my account</button>
            </div>
            {action && (
                <form key={action} onSubmit={manageData} className="mt-4 grid max-w-md gap-4 rounded-2xl border border-[#2b2b2b] p-4">
                    {action === 'delete' && <>
                        <p className="text-sm">This permanently deletes your account, attempts, sprint history, and saved study materials.</p>
                        <label className="text-xs font-bold text-neutral-400">
                            Type DELETE to confirm
                            <input value={confirmation} onChange={event => setConfirmation(event.target.value)} required className={field} autoComplete="off" />
                        </label>
                    </>}
                    <label className="text-xs font-bold text-neutral-400">
                        Current password
                        <input name="currentPassword" type="password" required maxLength={128} autoComplete="current-password" className={field} />
                    </label>
                    {accountError && <p role="alert" className="text-sm text-rose-400">{accountError}</p>}
                    <div className="flex flex-wrap gap-3">
                        <button type="submit" className={`${control} ${action === 'delete' ? 'text-rose-400' : 'text-amber-400'}`} disabled={busy || (action === 'delete' && confirmation !== 'DELETE')}>
                            {busy ? 'Working…' : action === 'delete' ? 'Permanently delete account' : 'Download JSON'}
                        </button>
                        <button type="button" className={control} disabled={busy} onClick={() => choose()}>Cancel</button>
                    </div>
                </form>
            )}
        </section>
    );
}
