'use client';

import React, { useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  Download,
  Lock,
  Palette,
  Sliders,
  Upload,
} from 'lucide-react';
import { Modal } from '@/components/Modal';
import {
  CURRENCY_STYLES,
  formatCurrency,
  parseNonNegativeNumber,
  sanitizeNonNegativeNumericInput,
} from '@/domain/currencyFormatter';
import { formatPrettyDate } from '@/domain/cycleDateCalculator';
import {
  CurrencyFormatStyle,
  MealSyncTarget,
  ThemePreference,
} from '@/domain/types';
import { downloadJsonBackup, parseJsonBackup } from '@/services/reportExport';
import { useBudgetStore } from '@/store/budgetStore';

export default function SettingsPage() {
  const {
    state,
    activeCycle,
    updateSalaryDate,
    applyStartDayToCurrentCycle,
    scheduleStartDayForNextCycle,
    setCurrencyFormat,
    setMealSyncTarget,
    setTheme,
    setDefaultSalary,
    updateDefaultCategoryTemplate,
    setNotificationPref,
    setAppPin,
    setAppLockEnabled,
    restoreFromBackup,
  } = useBudgetStore();

  const prefs = state.preferences;
  const currency = prefs.currencyFormat;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [dayPickerOpen, setDayPickerOpen] = useState(false);
  const [pendingPickedDay, setPendingPickedDay] = useState<number | null>(null);

  const [salaryModalOpen, setSalaryModalOpen] = useState(false);
  const [salaryInput, setSalaryInput] = useState('');

  const [templatesOpen, setTemplatesOpen] = useState(false);

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [restoreError, setRestoreError] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Settings
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Configure custom month start dates, default templates, currency
          format, PIN lock, alerts, and JSON backups
        </p>
      </div>

      {/* Budget Cycle Configuration */}
      <SettingsSection icon={Calendar} title="Budget Cycle Configuration">
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Salary Date (30-Day Cycle Progress)
              </div>
              <div className="text-xs text-slate-500">
                Active window: {formatPrettyDate(activeCycle.startDate)} –{' '}
                {formatPrettyDate(activeCycle.endDate)}
              </div>
            </div>
            <input
              type="date"
              value={activeCycle.startDate}
              onChange={(e) => {
                if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
                  updateSalaryDate(e.target.value, 30);
                }
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#0F3D7A] dark:border-slate-700 dark:bg-slate-800 dark:text-blue-200"
            />
          </div>

          <button
            type="button"
            onClick={() => setDayPickerOpen(true)}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
          >
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Custom Month Start Day (1–31)
              </div>
              <div className="text-xs text-slate-500">
                {prefs.pendingNextCycleStartDay !== null
                  ? `Current: Day ${prefs.cycleStartDay} (Next cycle: Day ${prefs.pendingNextCycleStartDay})`
                  : `Starts on day ${prefs.cycleStartDay} each month (auto-clamps on short months)`}
              </div>
            </div>
            <span className="rounded-lg bg-[#DBEAFE] px-3 py-1 text-xs font-bold text-[#0F3D7A] dark:bg-blue-950/70 dark:text-blue-200">
              Day {prefs.cycleStartDay}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSalaryInput(String(prefs.defaultSalary));
              setSalaryModalOpen(true);
            }}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
          >
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Default Monthly Salary
              </div>
              <div className="text-xs text-slate-500">
                Pre-filled when spawning new budget cycles
              </div>
            </div>
            <span className="tabular-nums text-sm font-bold text-[#0F3D7A] dark:text-blue-300">
              {formatCurrency(prefs.defaultSalary, currency)}
            </span>
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Meal Planner Sync Target
              </div>
              <div className="text-xs text-slate-500">
                Choose which Food subsection field auto-syncs from weekly meals
              </div>
            </div>
            <select
              value={prefs.mealSyncTarget}
              onChange={(e) =>
                setMealSyncTarget(e.target.value as MealSyncTarget)
              }
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="actual">Food Actual Amount</option>
              <option value="allocated">Food Allocated Budget</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setTemplatesOpen(true)}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
          >
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Default Category Templates
              </div>
              <div className="text-xs text-slate-500">
                Customize default Savings, Wants, and Needs allocations
              </div>
            </div>
            <Sliders className="h-4 w-4 text-slate-400" />
          </button>
        </div>
      </SettingsSection>

      {/* Display & Formatting */}
      <SettingsSection icon={Palette} title="Display & Formatting">
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Currency Format
              </div>
              <div className="text-xs text-slate-500">
                Thousand-separated formatting across all screens &amp; PDFs
              </div>
            </div>
            <select
              value={prefs.currencyFormat}
              onChange={(e) =>
                setCurrencyFormat(e.target.value as CurrencyFormatStyle)
              }
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
            >
              {CURRENCY_STYLES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Appearance Theme
              </div>
              <div className="text-xs text-slate-500">
                Royal &amp; Ocean Blue palette in light or dark mode
              </div>
            </div>
            <select
              value={prefs.theme}
              onChange={(e) => setTheme(e.target.value as ThemePreference)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
        </div>
      </SettingsSection>

      {/* Security & Privacy */}
      <SettingsSection icon={Lock} title="Security & Privacy">
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <button
            type="button"
            onClick={() => {
              setPinInput('');
              setPinModalOpen(true);
            }}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
          >
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {prefs.pinHash ? 'Change App PIN' : 'Set App PIN'}
              </div>
              <div className="text-xs text-slate-500">
                {prefs.pinHash
                  ? 'SHA-256 hashed PIN is stored locally in this browser'
                  : 'Set a 4–6 digit PIN to protect your financial dashboard'}
              </div>
            </div>
            <span className="text-xs font-bold text-[#1E64C8]">
              {prefs.pinHash ? 'Update' : 'Configure'}
            </span>
          </button>

          <ToggleRow
            label="Require PIN Lock on Launch"
            description="Locks the dashboard until your PIN is entered"
            checked={prefs.appLockEnabled}
            onChange={(val) => {
              if (val && !prefs.pinHash) {
                setPinInput('');
                setPinModalOpen(true);
                return;
              }
              setAppLockEnabled(val);
            }}
          />
        </div>
      </SettingsSection>

      {/* Notifications & Alerts */}
      <SettingsSection icon={Bell} title="Budget Threshold Alerts">
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <ToggleRow
            label="New Cycle Start Notification"
            description="Alert when a new custom budget cycle begins"
            checked={prefs.notifyCycleStart}
            onChange={(v) => setNotificationPref('notifyCycleStart', v)}
          />
          <ToggleRow
            label="80% Subsection Budget Alert"
            description="Warn when any subsection reaches 80% of its allocation"
            checked={prefs.notifyThreshold80}
            onChange={(v) => setNotificationPref('notifyThreshold80', v)}
          />
          <ToggleRow
            label="100% Subsection Limit Alert"
            description="Alert immediately when a subsection reaches or exceeds 100%"
            checked={prefs.notifyThreshold100}
            onChange={(v) => setNotificationPref('notifyThreshold100', v)}
          />
        </div>
      </SettingsSection>

      {/* Data Portability & Backup */}
      <SettingsSection icon={Download} title="Data Portability & JSON Backup">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <button
            type="button"
            onClick={() => downloadJsonBackup(state)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E64C8]"
          >
            <Download className="h-4 w-4" />
            Export Full JSON Backup
          </button>

          <button
            type="button"
            onClick={() => {
              setRestoreError(null);
              fileInputRef.current?.click();
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Upload className="h-4 w-4" />
            Restore JSON Backup
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              try {
                const text = await file.text();
                const backup = parseJsonBackup(text);
                restoreFromBackup(backup);
              } catch (err) {
                setRestoreError(
                  err instanceof Error ? err.message : 'Failed to parse backup.'
                );
              }
            }}
          />
        </div>
        {restoreError && (
          <p className="px-4 pb-3 text-xs font-semibold text-red-600">
            {restoreError}
          </p>
        )}
      </SettingsSection>

      {/* Day Picker Grid Modal */}
      <Modal
        open={dayPickerOpen}
        onClose={() => setDayPickerOpen(false)}
        title="Select Custom Month Start Day (1–31)"
        subtitle="Short months (e.g., February or April) clamp automatically to their last valid calendar day."
      >
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
            const selected = day === prefs.cycleStartDay;
            return (
              <button
                key={day}
                type="button"
                onClick={() => {
                  setDayPickerOpen(false);
                  if (day !== prefs.cycleStartDay) {
                    setPendingPickedDay(day);
                  }
                }}
                className={`rounded-xl py-2.5 text-sm font-bold transition ${
                  selected
                    ? 'bg-[#0F3D7A] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-[#DBEAFE] hover:text-[#0F3D7A] dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {day}
              </button>
            );
          })}
        </div>
      </Modal>

      {/* Change Application Policy Dialog (Current vs Next Cycle) */}
      <Modal
        open={pendingPickedDay !== null}
        onClose={() => setPendingPickedDay(null)}
        title={`Apply Start Day ${pendingPickedDay}?`}
        subtitle="Choose how to apply your new financial month start day."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Would you like to update your <strong>current active cycle</strong>{' '}
            immediately, or keep your current period intact and start using day{' '}
            <strong>{pendingPickedDay}</strong> on the <strong>next cycle</strong>?
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingPickedDay(null)}
              className="rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (pendingPickedDay !== null) {
                  scheduleStartDayForNextCycle(pendingPickedDay);
                }
                setPendingPickedDay(null);
              }}
              className="rounded-xl border border-[#0F3D7A] px-3.5 py-2 text-xs font-bold text-[#0F3D7A] hover:bg-[#DBEAFE]/50 dark:border-blue-400 dark:text-blue-300"
            >
              Starting Next Cycle
            </button>
            <button
              type="button"
              onClick={() => {
                if (pendingPickedDay !== null) {
                  applyStartDayToCurrentCycle(pendingPickedDay);
                }
                setPendingPickedDay(null);
              }}
              className="rounded-xl bg-[#0F3D7A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1E64C8]"
            >
              Current Active Cycle
            </button>
          </div>
        </div>
      </Modal>

      {/* Default Salary Modal */}
      <Modal
        open={salaryModalOpen}
        onClose={() => setSalaryModalOpen(false)}
        title="Default Monthly Salary"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setDefaultSalary(parseNonNegativeNumber(salaryInput));
            setSalaryModalOpen(false);
          }}
        >
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={salaryInput}
            onChange={(e) => {
              const clean = sanitizeNonNegativeNumericInput(e.target.value);
              if (clean !== null) setSalaryInput(clean);
            }}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSalaryModalOpen(false)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
            >
              Save
            </button>
          </div>
        </form>
      </Modal>

      {/* Default Templates Modal */}
      <Modal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        title="Default Category Templates"
        subtitle="Allocations applied automatically when creating a new cycle."
      >
        <div className="space-y-3">
          {state.defaultCategories.map((tpl) => (
            <div
              key={tpl.categoryType}
              className="flex items-center justify-between gap-3"
            >
              <span className="text-sm font-semibold">{tpl.name}</span>
              <input
                type="text"
                inputMode="decimal"
                value={String(tpl.defaultAllocated)}
                onChange={(e) => {
                  const clean = sanitizeNonNegativeNumericInput(e.target.value);
                  if (clean === null) return;
                  updateDefaultCategoryTemplate(
                    tpl.categoryType,
                    parseNonNegativeNumber(clean)
                  );
                }}
                className="tabular-nums w-32 rounded-xl border border-slate-300 px-3 py-1.5 text-right text-sm font-semibold dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          ))}
        </div>
      </Modal>

      {/* Set PIN Modal */}
      <Modal
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        title="Set App PIN (4–6 Digits)"
      >
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (pinInput.length < 4) return;
            await setAppPin(pinInput);
            setPinModalOpen(false);
          }}
        >
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            autoFocus
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
            placeholder="Enter 4–6 digits"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-center text-lg font-bold tracking-[0.4em] dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPinModalOpen(false)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pinInput.length < 4}
              className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8] disabled:opacity-50"
            >
              Save PIN
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function SettingsSection({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center gap-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
        <Icon className="h-3.5 w-3.5 text-[#0F3D7A] dark:text-blue-400" />
        <span>{title}</span>
      </div>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {children}
      </div>
    </section>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3.5">
      <div>
        <div className="text-sm font-semibold text-slate-900 dark:text-white">
          {label}
        </div>
        <div className="text-xs text-slate-500">{description}</div>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4.5 w-4.5 accent-[#0F3D7A]"
      />
    </label>
  );
}
