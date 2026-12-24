import type { PracticeAttempt } from './practice';

const localKey = (id: string) => 'prepleague:guest:practice:' + id;

export function guestProgress(id: string): PracticeAttempt | 'skipped' | null {
    try {
        return JSON.parse(sessionStorage.getItem(localKey(id)) || 'null');
    } catch { return null; }
}

export function saveGuestProgress(id: string, value: PracticeAttempt | 'skipped') {
    try {
        if (value === 'skipped' && guestProgress(id)) return;
        sessionStorage.setItem(localKey(id), JSON.stringify(value));
    } catch {
        // Practice still works when browser storage is unavailable.
    }
}

export async function practiceFetch<T>(url: string, init?: RequestInit): Promise<T> {
    const response = await fetch(url, init);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Unable to complete the request. Please try again.');
    return data;
}

