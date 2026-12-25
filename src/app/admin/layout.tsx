import { redirect } from 'next/navigation';
import Link from 'next/link';
import { requireContentReviewer } from '@/lib/auth';
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
    const { error, role } = await requireContentReviewer();
    if (error) redirect(error.status === 401 ? '/login' : '/dashboard');
    return <><nav aria-label="Content administration" className="bg-[#141414] text-amber-400 p-4 flex flex-wrap gap-6">
        <Link href="/admin/review">Question review</Link>
        {role === 'ADMIN' && <>
            <Link href="/admin/import">Import questions</Link>
            <Link href="/admin/reports">Reported questions</Link>
        </>}
    </nav>{children}</>;
}
