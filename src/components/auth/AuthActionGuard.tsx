'use client';

import { cloneElement, useId, useState, type MouseEvent, type ReactElement } from 'react';
import Link from 'next/link';
import { CheckCircleOutlinedIcon, CloseIcon } from '@/components/icons';
import { useAuth } from '@/contexts/AuthContext';

interface AuthActionGuardProps {
    children: ReactElement<{ onClick?: (event: MouseEvent) => void }>;
    onAction?: () => void;
}

export function AuthActionGuard({ children, onAction }: AuthActionGuardProps) {
    const { user } = useAuth();
    const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
    const titleId = useId();

    function handleClick(event: MouseEvent) {
        if (!user) {
            event.preventDefault();
            event.stopPropagation();
            dialog?.showModal();
            return;
        }
        onAction?.();
        children.props.onClick?.(event);
    }

    return <>
        {cloneElement(children, { onClick: handleClick })}
        <dialog ref={setDialog} aria-labelledby={titleId}
            onClick={event => { if (event.target === event.currentTarget) dialog?.close(); }}
            className="group max-h-[90dvh] w-[min(92vw,384px)] overflow-x-hidden rounded-3xl border border-neutral-800/50 bg-[#0a0a0a] text-white shadow-[0_0_50px_rgba(0,0,0,0.5)] backdrop:bg-black/60 backdrop:backdrop-blur-md">
            <div className="relative overflow-hidden p-6 text-center sm:p-8">
                <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-60 w-60 rounded-full bg-amber-500/20 blur-[80px] transition-colors duration-500 group-hover:bg-amber-500/30" />
                <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -left-20 h-60 w-60 rounded-full bg-violet-600/10 blur-[80px] transition-colors duration-500 group-hover:bg-violet-600/20" />
                <button type="button" aria-label="Close sign-in prompt" onClick={() => dialog?.close()}
                    className="absolute right-4 top-4 z-20 grid h-10 w-10 place-items-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-800/50 hover:text-white">
                    <CloseIcon sx={{ fontSize: '1.2rem' }} />
                </button>
                <div className="relative flex flex-col items-center">
                    <div aria-hidden="true" className="mb-6 grid h-14 w-14 place-items-center rounded-2xl border border-neutral-700 bg-gradient-to-br from-neutral-800 to-neutral-900 text-2xl shadow-xl transition-transform duration-500 group-hover:scale-105">🔒</div>
                    <h2 id={titleId} className="mb-2 text-2xl font-bold tracking-tight">Unlock Full Access</h2>
                    <p className="mb-8 text-sm leading-relaxed text-neutral-400">Create your account to track your progress.</p>
                    <ul className="mb-8 w-full space-y-3 pl-4 text-left">
                        {['Bookmark important questions', 'Track accuracy and solve time', 'Maintain your daily streak'].map(feature => (
                            <li key={feature} className="flex items-center gap-3 text-sm text-neutral-300">
                                <CheckCircleOutlinedIcon sx={{ fontSize: '1rem' }} className="text-emerald-500" />
                                {feature}
                            </li>
                        ))}
                    </ul>
                    <div className="w-full space-y-3">
                        <Link href="/register" className="block w-full rounded-xl bg-white py-3.5 font-bold text-black shadow-[0_0_20px_rgba(255,255,255,0.1)] transition-all hover:scale-[1.02] hover:bg-neutral-200">Create Account</Link>
                        <Link href="/login" className="block w-full rounded-xl border border-neutral-800 bg-neutral-800/50 py-3.5 font-bold text-white transition-all hover:border-neutral-700 hover:bg-neutral-800">Log In</Link>
                    </div>
                    <p className="mt-6 text-[10px] font-bold uppercase tracking-widest text-neutral-400">No Credit Card Required</p>
                </div>
            </div>
        </dialog>
    </>;
}
