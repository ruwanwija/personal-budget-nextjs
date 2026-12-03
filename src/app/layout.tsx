import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { BudgetStoreProvider } from '@/store/budgetStore';
import { AppShell } from '@/components/AppShell';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Personal Budget — Financial Management',
  description:
    'Offline-first Personal Financial Management web app with custom salary cycles, 3-category variance tracking, savings shortfall accountability, and mode-wise weekly meal planning.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} antialiased`}>
        <BudgetStoreProvider>
          <AppShell>{children}</AppShell>
        </BudgetStoreProvider>
      </body>
    </html>
  );
}
