import { redirect } from 'next/navigation';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
    const { error } = await requireAdmin();
    if (error) redirect(error.status === 401 ? '/login' : '/dashboard');
    return <><nav className="bg-[#141414] text-amber-400 p-4 flex gap-6"><Link href="/admin/review">Question review</Link><Link href="/admin/reports">Reported questions</Link></nav>{children}</>;
}
