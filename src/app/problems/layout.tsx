import { Metadata } from 'next';
import Header from '@/components/layout/Header';

export const metadata: Metadata = {
    title: "Practice SSC CGL Previous Year Questions",
    description: "Practice English SSC CGL previous year questions in Quantitative Aptitude and Reasoning. Browse by topic, year, and difficulty.",
    keywords: ["SSC CGL PYQ", "SSC CGL questions", "Quantitative Aptitude questions", "Reasoning questions", "previous year questions", "SSC CGL 2024"],
    openGraph: {
        title: "Practice SSC CGL Questions - PrepLeague",
        description: "Practice English SSC CGL previous year questions in Quant and Reasoning.",
        type: "website",
    },
};

export default function ProblemsLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <div className="min-h-screen bg-background font-sans antialiased">
            <Header activePage="problems" />
            {children}
        </div>
    )
}

