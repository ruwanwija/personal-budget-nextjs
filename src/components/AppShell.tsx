'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Wallet,
  CalendarPlus,
  Landmark,
  Utensils,
  PieChart,
  Settings,
  Lock,
  X,
  AlertTriangle,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { useBudgetStore } from '@/store/budgetStore';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', mobileLabel: 'Home', icon: LayoutDashboard },
  { href: '/budget', label: 'Budget', mobileLabel: 'Budget', icon: Wallet },
  { href: '/meals', label: 'Meals', mobileLabel: 'Meals', icon: Utensils },
  {
    href: '/savings',
    label: 'Accounts & Wealth',
    mobileLabel: 'Accounts',
    icon: Landmark,
  },
  {
    href: '/planner',
    label: 'Next Month',
    mobileLabel: 'Plan',
    icon: CalendarPlus,
  },
  { href: '/analytics', label: 'Charts', mobileLabel: 'Charts', icon: PieChart },
  { href: '/settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    hydrated,
    state,
    isUnlocked,
    unlockWithPin,
    lockAppNow,
    toasts,
    dismissToast,
  } = useBudgetStore();

  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f3f6fb] dark:bg-[#0b1220]">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#0F3D7A] border-t-transparent" />
      </div>
    );
  }

  if (state.preferences.appLockEnabled && state.preferences.pinHash && !isUnlocked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#0F3D7A] to-[#1E64C8] p-6">
        <div className="w-full max-w-sm rounded-2xl bg-white p-7 shadow-2xl dark:bg-slate-900">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#DBEAFE] text-[#0F3D7A]">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="text-center text-xl font-bold text-slate-900 dark:text-white">
            Unlock Personal Budget
          </h1>
          <p className="mt-1 text-center text-xs text-slate-500 dark:text-slate-400">
            Enter your PIN to access your local financial data.
          </p>
          <form
            className="mt-5 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await unlockWithPin(pinInput.trim());
              if (!ok) {
                setPinError('Incorrect PIN. Please try again.');
                setPinInput('');
              } else {
                setPinError(null);
                setPinInput('');
              }
            }}
          >
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder="Enter 4–6 digit PIN"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-center text-lg font-bold tracking-[0.4em] text-slate-900 focus:border-[#0F3D7A] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            {pinError && (
              <p className="text-center text-xs font-medium text-red-600">
                {pinError}
              </p>
            )}
            <button
              type="submit"
              className="w-full rounded-xl bg-[#0F3D7A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1E64C8]"
            >
              Unlock
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-64 md:flex-col md:justify-between md:border-r md:border-slate-200 md:bg-white md:p-4 dark:md:border-slate-800 dark:md:bg-slate-900">
        <div>
          <div className="mb-6 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-[#0F3D7A] to-[#1E64C8] p-4 text-white shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold leading-tight">
                Personal Budget
              </div>
              <div className="text-[11px] text-blue-100">
                PFM Web Suite
              </div>
            </div>
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active =
                href === '/' ? pathname === '/' : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    active
                      ? 'bg-[#DBEAFE] text-[#0F3D7A] dark:bg-blue-950/70 dark:text-blue-200'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          {state.preferences.appLockEnabled && state.preferences.pinHash && (
            <button
              type="button"
              onClick={lockAppNow}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Lock className="h-3.5 w-3.5" />
              Lock App
            </button>
          )}
          <p className="px-2 text-[11px] text-slate-400">
            100% Offline-First • Local Browser Storage
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 pb-24 md:pb-10">
        <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-sm md:hidden dark:border-slate-800 dark:bg-slate-900/95">
        <div className="grid grid-cols-7">
          {NAV_ITEMS.map(({ href, mobileLabel, icon: Icon }) => {
            const active =
              href === '/' ? pathname === '/' : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex flex-col items-center gap-1 py-2 text-[10px] font-semibold transition ${
                  active
                    ? 'text-[#0F3D7A] dark:text-blue-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span
                  className={`rounded-full px-2 py-1 ${
                    active
                      ? 'bg-[#DBEAFE] dark:bg-blue-950/70'
                      : 'bg-transparent'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span>{mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed right-4 top-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
          {toasts.map((t) => {
            const colors =
              t.tone === 'danger'
                ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100'
                : t.tone === 'warning'
                  ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100'
                  : t.tone === 'success'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-100'
                    : 'border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-100';
            return (
              <div
                key={t.id}
                className={`flex items-start gap-2.5 rounded-xl border p-3 shadow-lg ${colors}`}
              >
                {t.tone === 'danger' || t.tone === 'warning' ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                ) : t.tone === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <div className="flex-1 text-xs">
                  <p className="font-bold">{t.title}</p>
                  {t.description && <p className="mt-0.5 opacity-90">{t.description}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  className="opacity-70 hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
