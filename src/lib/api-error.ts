import { NextResponse } from 'next/server';

export class ApiError extends Error {
    constructor(public status: number, message: string) { super(message); }
}
export function apiError(error: unknown) {
    if (error instanceof ApiError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof SyntaxError) return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    console.error('API request failed:', error);
    return NextResponse.json({ error: 'Unable to complete request. Please try again.' }, { status: 500 });
}
