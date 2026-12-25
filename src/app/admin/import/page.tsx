import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import ImportQuestions from './ImportQuestions';

export default async function ImportPage() {
    const { error } = await requireAdmin();
    if (error) redirect('/admin/review');
    return <ImportQuestions />;
}
