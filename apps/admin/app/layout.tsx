import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Trainer Companion — Data console',
  description: 'Internal bundle QA and local overrides. Not a customer-facing surface.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
