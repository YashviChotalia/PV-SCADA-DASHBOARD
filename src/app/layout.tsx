import type { Metadata } from 'next';
import '@/styles/globals.css';
import AntdConfigProvider from '@/components/providers/AntdConfigProvider';

export const metadata: Metadata = {
  title: 'REVARQ — Dynamic PV Array Reconfiguration & Optimization Platform',
  description: 'Industrial-grade photovoltaic supervisory control and decision-support system with topology optimization.',
  icons: {
    icon: '/favicon.ico',
    shortcut: '/favicon.ico',
    apple: '/logo.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>
        <AntdConfigProvider>
          {children}
        </AntdConfigProvider>
      </body>
    </html>
  );
}
