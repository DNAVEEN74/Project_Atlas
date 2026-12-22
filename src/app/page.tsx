import type { Metadata } from 'next';
import LandingPage from './LandingPage';

const title = 'PrepLeague — Aptitude & Reasoning, for Everyone';
const description = 'Build confidence in aptitude and reasoning with focused practice, clear explanations, timed sprints, and insight into your progress.';

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  keywords: ['aptitude practice', 'quantitative aptitude', 'logical reasoning', 'problem solving', 'placement preparation'],
  openGraph: { title, description, images: [{ url: '/logo-final.png', alt: 'PrepLeague' }] },
  twitter: { card: 'summary', title, description, images: ['/logo-final.png'] },
};

export default function Home() { return <LandingPage />; }
