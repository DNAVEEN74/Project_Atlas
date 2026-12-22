import { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Create your account',
    description: 'Create your PrepLeague account to practice aptitude and reasoning, understand solutions, and track your progress.',
    robots: {
        index: false,
        follow: false,
    },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
    return children;
}
