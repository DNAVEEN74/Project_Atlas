'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function LegacySprintSummary() {
    const router = useRouter();
    useEffect(() => {
        let id: unknown;
        try {
            id = JSON.parse(sessionStorage.getItem('sprintResults') ?? 'null')?.sprintId;
        } catch {
            // Older tabs may have an incomplete local record.
        }
        router.replace(typeof id === 'string' && /^[a-f\d]{24}$/i.test(id) ? `/sprint/${id}/summary` : '/sprint/history');
    }, [router]);
    return <p className="p-6 text-neutral-300" role="status">Loading sprint history…</p>;
}
