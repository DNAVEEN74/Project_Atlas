import type { Metadata } from "next";
import { Suspense } from 'react';
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { Providers } from "./_providers/providers";
import { CookieConsent } from '@/components/ui/CookieConsent';
import { AnalyticsPageviews } from '@/components/ui/AnalyticsPageviews';
import { analyticsEnabled } from '@/lib/product-analytics';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://prepleague.in';

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: {
    default: "PrepLeague - Aptitude & Reasoning Practice",
    template: "%s | PrepLeague",
  },
  description: "Build confidence in aptitude and reasoning with focused practice, clear explanations, timed sprints, and insight into your progress.",
  keywords: [
    "Aptitude practice",
    "Logical reasoning",
    "Quantitative aptitude",
    "Reasoning practice",
    "Previous year questions",
    "PYQ practice",
    "aptitude test",
    "competitive exam preparation",
    "mock test",
    "Placement preparation",
  ],
  authors: [{ name: "PrepLeague" }],
  creator: "PrepLeague",
  publisher: "PrepLeague",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: BASE_URL,
    siteName: "PrepLeague",
    title: "PrepLeague - Aptitude & Reasoning Practice",
    description: "Build aptitude and reasoning skills through focused practice, clear explanations, timed sprints, and progress tracking.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "PrepLeague - Aptitude & Reasoning Practice",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "PrepLeague - Aptitude & Reasoning Practice",
    description: "Build aptitude and reasoning skills through focused practice, clear explanations, timed sprints, and progress tracking.",
    images: ["/og-image.png"],
  },
  verification: {
    // TODO: Get this from Google Search Console → Add Property → HTML tag method
    // google: "paste-your-code-here",
  },
  alternates: {
    canonical: BASE_URL,
  },
  icons: {
    icon: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
};

// JSON-LD Organization Schema
const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "EducationalOrganization",
  name: "PrepLeague",
  url: BASE_URL,
  logo: `${BASE_URL}/logo-final.png`,
  description: "Aptitude and reasoning practice with clear explanations, timed sprints, and progress tracking.",
  sameAs: [
    // Add your social profiles here as you create them
    // "https://twitter.com/prepleague",
    // "https://instagram.com/prepleague",
  ],
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "customer support",
    availableLanguage: ["English", "Hindi"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
      </head>
      <body suppressHydrationWarning>
        <Providers>
          {children}
          {analyticsEnabled && (
            <>
              <CookieConsent />
              <Suspense fallback={null}><AnalyticsPageviews /></Suspense>
            </>
          )}
        </Providers>
      </body>
    </html>
  );
}
