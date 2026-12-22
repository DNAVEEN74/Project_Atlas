import { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Sign In to PrepLeague',
    description: 'Log in to PrepLeague to continue your aptitude and reasoning practice.',
    robots: {
        index: false,
        follow: false,
    },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
    return children;
}
