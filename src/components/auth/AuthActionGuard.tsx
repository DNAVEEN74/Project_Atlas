'use client';

import { cloneElement, useId, useState, type MouseEvent, type ReactElement } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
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
        <dialog ref={setDialog} aria-labelledby={titleId} className="max-h-[90dvh] w-[min(90vw,400px)] rounded-xl border border-border bg-card p-5 text-foreground backdrop:bg-black/70">
            <header className="flex items-center justify-between gap-2">
                <h2 id={titleId} className="text-lg font-bold">Sign in to continue</h2>
                <button type="button" aria-label="Close sign-in prompt" onClick={() => dialog?.close()} className="grid h-10 w-10 place-items-center rounded-lg hover:bg-muted"><X size={18} /></button>
            </header>
            <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/login" className="inline-flex min-h-11 items-center rounded-lg bg-amber-500 px-4 text-sm font-semibold text-neutral-950">Log in</Link>
                <Link href="/register" className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted">Create account</Link>
            </div>
        </dialog>
    </>;
}
