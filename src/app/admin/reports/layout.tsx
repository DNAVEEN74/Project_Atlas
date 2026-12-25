import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';

export default async function ReportsLayout({ children }: { children: React.ReactNode }) {
    const { error } = await requireAdmin();
    if (error) redirect('/admin/review');
    return children;
}
