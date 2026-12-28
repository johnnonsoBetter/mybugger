import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'BugBoard — Evidence first bug reports',
  description: 'Reproduce a seeded staging bug, capture timestamped evidence, and build a reviewable report with browser-run agents.',
  openGraph: {
    title: 'BugBoard — Evidence first bug reports',
    description: 'A local-first QA workspace for clearer, evidence-grounded bug reports.',
  },
  twitter: {
    card: 'summary',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
