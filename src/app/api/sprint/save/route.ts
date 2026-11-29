import { NextResponse } from 'next/server';
export async function POST() {
    return NextResponse.json({ error: 'This practice version has been retired. Start a new session from the dashboard.' }, { status: 410 });
}
