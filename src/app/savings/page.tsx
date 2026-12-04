'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  CreditCard,
  Edit3,
  Landmark,
  Minus,
  PiggyBank,
  Plus,
  Receipt,
  Send,
  Star,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { Modal } from '@/components/Modal';
import {
  formatCurrency,
  formatPercent,
  parseNonNegativeNumber,
  sanitizeNonNegativeNumericInput,
} from '@/domain/currencyFormatter';
import { formatPrettyDate } from '@/domain/cycleDateCalculator';
import {
  BudgetCategoryType,
  CreditCardItem,
  HoldingType,
  LoanItem,
  SavingsHolding,
} from '@/domain/types';
import { computeCategorySummaries } from '@/domain/varianceCalculator';
import { useBudgetStore } from '@/store/budgetStore';

type BanksLoansSubTab = 'banks' | 'portfolio' | 'cards' | 'loans';

const HOLDING_TYPE_LABELS: Record<HoldingType, string> = {
  fixed_deposit: 'Fixed Deposit',
  mutual_fund: 'Mutual Fund',
  income_fund: 'Income Fund',
  savings_account: 'Savings Account',
  other: 'Other Investment',
};

const TRANSFER_STORAGE_KEY = 'pfm_bank_transfers_done_v1';

interface BankAccountConfig {
  id: 'boc' | 'sampath' | 'softlogic';
  bankName: string;
  subtitle: string;
  categoryType: BudgetCategoryType;
  isPrimary: boolean;
  accentBg: string;
  accentBadge: string;
  barColor: string;
}

const BANK_ACCOUNTS: BankAccountConfig[] = [
  {
    id: 'boc',
    bankName: 'BOC Bank',
    subtitle: 'Primary Bank • Receives Monthly Income & Holds Wants',
    categoryType: 'wants',
    isPrimary: true,
    accentBg: 'from-[#0F3D7A] to-[#1E64C8]',
    accentBadge:
      'bg-[#DBEAFE] text-[#0F3D7A] dark:bg-blue-950/70 dark:text-blue-200',
    barColor: 'bg-[#1E64C8]',
  },
  {
    id: 'sampath',
    bankName: 'Sampath Bank',
    subtitle: 'Dedicated Account for Monthly Needs',
    categoryType: 'needs',
    isPrimary: false,
    accentBg: 'from-amber-600 to-orange-500',
    accentBadge:
      'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    barColor: 'bg-amber-500',
  },
  {
    id: 'softlogic',
    bankName: 'Softlogic Investment',
    subtitle: 'Mutual Funds & Income Fund • Savings & Investments',
    categoryType: 'savings',
    isPrimary: false,
    accentBg: 'from-emerald-700 to-teal-600',
    accentBadge:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    barColor: 'bg-emerald-600',
  },
];

export default function BanksAndLoansPage() {
  const {
    state,
    activeCycle,
    loans,
    savingsHoldings,
    creditCards,
    addLoan,
    updateLoan,
    deleteLoan,
    addLoanPayment,
    deleteLoanPayment,
    addSavingsHolding,
    updateSavingsHolding,
    deleteSavingsHolding,
    adjustSavingsHoldingAmount,
    deleteHoldingWithdrawal,
    addFixedDepositEntry,
    deleteFixedDepositEntry,
    addCreditCard,
    updateCreditCard,
    deleteCreditCard,
    addCreditCardTransaction,
    deleteCreditCardTransaction,
  } = useBudgetStore();

  const currency = state.preferences.currencyFormat;

  const [activeSubTab, setActiveSubTab] = useState<BanksLoansSubTab>('banks');
  const [expandedHoldings, setExpandedHoldings] = useState<
    Record<string, boolean>
  >({});

  // Persisted per-cycle bank transfer checklist (key: `${cycleId}:${bankId}`)
  const [transfersDone, setTransfersDone] = useState<Record<string, boolean>>(
    {}
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(TRANSFER_STORAGE_KEY);
      if (raw) {
        setTransfersDone(JSON.parse(raw) as Record<string, boolean>);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleTransferDone = (bankId: string) => {
    const key = `${activeCycle.id}:${bankId}`;
    setTransfersDone((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(TRANSFER_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  // Loan Modals
  const [loanFormModal, setLoanFormModal] = useState<
    { mode: 'add' } | { mode: 'edit'; loan: LoanItem } | null
  >(null);
  const [loanNameInput, setLoanNameInput] = useState('');
  const [loanDepositKey, setLoanDepositKey] = useState('');
  const [loanLenderInput, setLoanLenderInput] = useState('');
  const [loanLinkedHoldingId, setLoanLinkedHoldingId] = useState<string>('');
  const [loanPrincipalInput, setLoanPrincipalInput] = useState('');
  const [loanPaidInput, setLoanPaidInput] = useState('');
  const [loanRateInput, setLoanRateInput] = useState('');
  const [loanDueDayInput, setLoanDueDayInput] = useState('');

  const [paymentLoanId, setPaymentLoanId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentNote, setPaymentNote] = useState('');

  // Savings & Investments Holding Modal
  const [holdingFormModal, setHoldingFormModal] = useState<
    { mode: 'add' } | { mode: 'edit'; holding: SavingsHolding } | null
  >(null);
  const [holdNameInput, setHoldNameInput] = useState('');
  const [holdInstInput, setHoldInstInput] = useState('');
  const [holdTypeInput, setHoldTypeInput] =
    useState<HoldingType>('fixed_deposit');
  const [holdAmountInput, setHoldAmountInput] = useState('');
  const [holdRateInput, setHoldRateInput] = useState('');
  const [holdMaturityInput, setHoldMaturityInput] = useState('');
  const [holdNoteInput, setHoldNoteInput] = useState('');

  const [adjustHoldingModal, setAdjustHoldingModal] = useState<{
    holdingId: string;
    kind: 'add' | 'withdraw';
  } | null>(null);
  const [adjustAmountInput, setAdjustAmountInput] = useState('');
  const [withdrawPurposeInput, setWithdrawPurposeInput] = useState('');
  const [withdrawDepositId, setWithdrawDepositId] = useState<string>('');
  const [fdNameInput, setFdNameInput] = useState('');
  const [fdRateInput, setFdRateInput] = useState('');
  const [fdMaturityInput, setFdMaturityInput] = useState('');
  const [fdNoteInput, setFdNoteInput] = useState('');

  // Credit Card Modals
  const [cardFormModal, setCardFormModal] = useState<
    { mode: 'add' } | { mode: 'edit'; card: CreditCardItem } | null
  >(null);
  const [ccNameInput, setCcNameInput] = useState('');
  const [ccBankInput, setCcBankInput] = useState('');
  const [ccLimitInput, setCcLimitInput] = useState('');
  const [ccBalanceInput, setCcBalanceInput] = useState('');
  const [ccStatementDayInput, setCcStatementDayInput] = useState('');
  const [ccDueDayInput, setCcDueDayInput] = useState('');
  const [ccLast4Input, setCcLast4Input] = useState('');

  const [cardTxModal, setCardTxModal] = useState<{
    cardId: string;
    kind: 'spend' | 'payment' | 'claim';
  } | null>(null);
  const [cardTxAmount, setCardTxAmount] = useState('');
  const [cardTxNote, setCardTxNote] = useState('');

  const suppTotal = useMemo(
    () => activeCycle.supplementaryIncomes.reduce((s, i) => s + i.amount, 0),
    [activeCycle.supplementaryIncomes]
  );
  const totalIncome = activeCycle.salaryAmount + suppTotal;

  const categories = useMemo(
    () =>
      computeCategorySummaries(
        activeCycle.categories,
        activeCycle.subsections,
        totalIncome
      ),
    [activeCycle.categories, activeCycle.subsections, totalIncome]
  );

  const wantsCat = categories.find((c) => c.type === 'wants');
  const needsCat = categories.find((c) => c.type === 'needs');
  const savingsCat = categories.find((c) => c.type === 'savings');

  const sampathTransfer = needsCat?.allocatedAmount ?? 0;
  const softlogicTransfer = savingsCat?.allocatedAmount ?? 0;
  const totalOutgoingFromBoc = sampathTransfer + softlogicTransfer;
  const bocWantsAmount = wantsCat?.allocatedAmount ?? 0;
  const unallocatedInBoc = Math.max(
    0,
    totalIncome - (bocWantsAmount + totalOutgoingFromBoc)
  );
  const totalKeptInBoc = Math.max(0, totalIncome - totalOutgoingFromBoc);

  const activePaymentLoan = useMemo(
    () =>
      paymentLoanId ? loans.find((l) => l.id === paymentLoanId) ?? null : null,
    [loans, paymentLoanId]
  );

  const loanTotals = useMemo(() => {
    const totalPrincipal = loans.reduce((s, l) => s + l.principalAmount, 0);
    const totalPaid = loans.reduce((s, l) => s + l.paidAmount, 0);
    const totalRemaining = loans.reduce(
      (s, l) => s + Math.max(0, l.principalAmount - l.paidAmount),
      0
    );
    const monthlyInstallments = loans.reduce(
      (s, l) =>
        s + (l.paidAmount < l.principalAmount ? l.monthlyInstallment : 0),
      0
    );
    return { totalPrincipal, totalPaid, totalRemaining, monthlyInstallments };
  }, [loans]);

  const portfolioTotals = useMemo(() => {
    const totalValue = savingsHoldings.reduce((s, h) => s + h.currentAmount, 0);
    const fixedDeposits = savingsHoldings
      .filter((h) => h.holdingType === 'fixed_deposit')
      .reduce((s, h) => s + h.currentAmount, 0);
    const fundsAndSavings = totalValue - fixedDeposits;
    return {
      totalValue,
      fixedDeposits,
      fundsAndSavings,
      count: savingsHoldings.length,
    };
  }, [savingsHoldings]);

  const cardTotals = useMemo(() => {
    const totalLimit = creditCards.reduce((s, c) => s + c.creditLimit, 0);
    const totalBalance = creditCards.reduce((s, c) => s + c.currentBalance, 0);
    const available = Math.max(0, totalLimit - totalBalance);
    const utilization = totalLimit > 0 ? totalBalance / totalLimit : 0;
    return { totalLimit, totalBalance, available, utilization };
  }, [creditCards]);

  const openAddCardModal = () => {
    setCcNameInput('');
    setCcBankInput('');
    setCcLimitInput('');
    setCcBalanceInput('0');
    setCcStatementDayInput('');
    setCcDueDayInput('');
    setCcLast4Input('');
    setCardFormModal({ mode: 'add' });
  };

  const openEditCardModal = (card: CreditCardItem) => {
    setCcNameInput(card.name);
    setCcBankInput(card.bank);
    setCcLimitInput(String(card.creditLimit));
    setCcBalanceInput(String(card.currentBalance));
    setCcStatementDayInput(card.statementDay ? String(card.statementDay) : '');
    setCcDueDayInput(card.dueDay ? String(card.dueDay) : '');
    setCcLast4Input(card.last4 ?? '');
    setCardFormModal({ mode: 'edit', card });
  };

  const openAddHoldingModal = (
    prefillType: HoldingType = 'fixed_deposit',
    prefillInstitution = ''
  ) => {
    setHoldNameInput('');
    setHoldInstInput(prefillInstitution);
    setHoldTypeInput(prefillType);
    setHoldAmountInput('');
    setHoldRateInput('');
    setHoldMaturityInput('');
    setHoldNoteInput('');
    setHoldingFormModal({ mode: 'add' });
  };

  const openEditHoldingModal = (holding: SavingsHolding) => {
    setHoldNameInput(holding.name);
    setHoldInstInput(holding.institution);
    setHoldTypeInput(holding.holdingType);
    setHoldAmountInput(
      holding.currentAmount === 0 ? '' : String(holding.currentAmount)
    );
    setHoldRateInput(
      holding.interestRate !== undefined ? String(holding.interestRate) : ''
    );
    setHoldMaturityInput(holding.maturityDate ?? '');
    setHoldNoteInput(holding.note ?? '');
    setHoldingFormModal({ mode: 'edit', holding });
  };

  const fdBankOptions = useMemo(() => {
    const banks = savingsHoldings
      .filter((h) => h.holdingType === 'fixed_deposit' && h.institution.trim())
      .map((h) => h.institution.trim());
    return Array.from(new Set(banks));
  }, [savingsHoldings]);

  const getDepositsForBank = (bankName: string) => {
    const bankFds = savingsHoldings.filter(
      (h) =>
        h.holdingType === 'fixed_deposit' &&
        h.institution.trim() === bankName.trim()
    );
    const list: Array<{
      key: string;
      holdingId: string;
      name: string;
      amount: number;
    }> = [];
    for (const fd of bankFds) {
      if (fd.deposits && fd.deposits.length > 0) {
        for (const dep of fd.deposits) {
          list.push({
            key: `${fd.id}:${dep.id}`,
            holdingId: fd.id,
            name: dep.name,
            amount: dep.amount,
          });
        }
      } else if (fd.currentAmount > 0) {
        list.push({
          key: fd.id,
          holdingId: fd.id,
          name: fd.name,
          amount: fd.currentAmount,
        });
      }
    }
    return list;
  };

  const selectedBankDeposits = useMemo(
    () => getDepositsForBank(loanLenderInput),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [savingsHoldings, loanLenderInput]
  );

  const openAddLoanModal = (prefillHolding?: SavingsHolding) => {
    const initialBank =
      prefillHolding?.institution.trim() || fdBankOptions[0] || '';
    const bankDeps = getDepositsForBank(initialBank);
    const firstDep = prefillHolding
      ? bankDeps.find((d) => d.holdingId === prefillHolding.id) ?? bankDeps[0]
      : bankDeps[0];
    setLoanLenderInput(initialBank);
    if (firstDep) {
      setLoanDepositKey(firstDep.key);
      setLoanLinkedHoldingId(firstDep.holdingId);
      setLoanNameInput(firstDep.name);
    } else {
      setLoanDepositKey('');
      setLoanLinkedHoldingId(prefillHolding?.id ?? '');
      setLoanNameInput('');
    }
    setLoanPrincipalInput('');
    setLoanPaidInput('0');
    setLoanRateInput('');
    setLoanDueDayInput('');
    setLoanFormModal({ mode: 'add' });
  };

  const openEditLoanModal = (loan: LoanItem) => {
    const bank = loan.lender.trim() || fdBankOptions[0] || '';
    const bankDeps = getDepositsForBank(bank);
    const matched = bankDeps.find(
      (d) =>
        d.name === loan.name &&
        (!loan.linkedHoldingId || d.holdingId === loan.linkedHoldingId)
    );
    setLoanLenderInput(bank);
    setLoanDepositKey(matched?.key ?? '');
    setLoanNameInput(loan.name);
    setLoanLinkedHoldingId(matched?.holdingId ?? loan.linkedHoldingId ?? '');
    setLoanPrincipalInput(String(loan.principalAmount));
    setLoanPaidInput(String(loan.paidAmount));
    setLoanRateInput(
      loan.interestRate !== undefined ? String(loan.interestRate) : ''
    );
    setLoanDueDayInput(loan.dueDay ? String(loan.dueDay) : '');
    setLoanFormModal({ mode: 'edit', loan });
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Accounts &amp; Wealth
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {formatPrettyDate(activeCycle.startDate)} –{' '}
            {formatPrettyDate(activeCycle.endDate)} • Monthly bank separation,
            savings &amp; investments portfolio, and loan tracking
          </p>
        </div>

        {activeSubTab === 'portfolio' && (
          <button
            type="button"
            onClick={() => openAddHoldingModal('fixed_deposit')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D7A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Savings / Investment
          </button>
        )}

        {activeSubTab === 'cards' && (
          <button
            type="button"
            onClick={openAddCardModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D7A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Credit Card
          </button>
        )}

      {activeSubTab === 'loans' && (
          <button
            type="button"
            onClick={() => openAddLoanModal()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D7A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Loan
          </button>
        )}
      </div>

      {/* Sub-Tab Switcher: Bank Separation | Savings & Investments | Loans */}
      <div className="inline-flex flex-wrap rounded-2xl border border-slate-200 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setActiveSubTab('banks')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeSubTab === 'banks'
              ? 'bg-[#0F3D7A] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          <Building2 className="h-4 w-4" />
          Bank Separation
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('portfolio')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeSubTab === 'portfolio'
              ? 'bg-[#0F3D7A] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          <PiggyBank className="h-4 w-4" />
          Savings &amp; Investments
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('cards')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeSubTab === 'cards'
              ? 'bg-[#0F3D7A] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          <CreditCard className="h-4 w-4" />
          Credit Cards
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('loans')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeSubTab === 'loans'
              ? 'bg-[#0F3D7A] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          <Landmark className="h-4 w-4" />
          Loans
        </button>
      </div>

      {activeSubTab === 'banks' && (
        <>
          {/* Primary Bank (BOC) Transfer Overview Banner */}
          <section className="rounded-3xl bg-gradient-to-br from-[#0F3D7A] to-[#1E64C8] p-6 text-white shadow-md">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-blue-100">
                  <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                  Primary Bank: BOC Bank
                </div>
                <div className="tabular-nums mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
                  {formatCurrency(totalIncome, currency)}
                </div>
                <p className="mt-1 text-xs text-blue-100">
                  Monthly income received into BOC Bank • Split across 3
                  dedicated accounts
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <div className="rounded-2xl bg-white/15 px-4 py-2.5 backdrop-blur-xs">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-blue-100">
                    Transfer Out
                  </div>
                  <div className="tabular-nums mt-0.5 text-base font-extrabold text-white">
                    {formatCurrency(totalOutgoingFromBoc, currency)}
                  </div>
                </div>
                <div className="rounded-2xl bg-white/15 px-4 py-2.5 backdrop-blur-xs">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-blue-100">
                    Keep in BOC
                  </div>
                  <div className="tabular-nums mt-0.5 text-base font-extrabold text-emerald-200">
                    {formatCurrency(totalKeptInBoc, currency)}
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Transfer Checklist */}
            <div className="mt-5 grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {[
                {
                  id: 'sampath',
                  label: 'BOC Bank → Sampath Bank',
                  purpose: 'Needs',
                  amount: sampathTransfer,
                },
                {
                  id: 'softlogic',
                  label: 'BOC Bank → Softlogic Investment',
                  purpose: 'Mutual Funds & Income Fund',
                  amount: softlogicTransfer,
                },
              ].map((t) => {
                const done = Boolean(
                  transfersDone[`${activeCycle.id}:${t.id}`]
                );
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleTransferDone(t.id)}
                    className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                      done
                        ? 'border-emerald-300/40 bg-emerald-400/20 text-white'
                        : 'border-white/20 bg-white/10 text-white hover:bg-white/15'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {done ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" />
                      ) : (
                        <Circle className="h-5 w-5 shrink-0 text-blue-200" />
                      )}
                      <div>
                        <div className="text-xs font-bold">{t.label}</div>
                        <div className="text-[11px] text-blue-100">
                          {t.purpose} •{' '}
                          {done ? 'Transferred' : 'Tap to mark transferred'}
                        </div>
                      </div>
                    </div>
                    <span className="tabular-nums text-sm font-extrabold">
                      {formatCurrency(t.amount, currency)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Bank Account Separation Cards */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {BANK_ACCOUNTS.map((bank) => {
              const cat = categories.find((c) => c.type === bank.categoryType);
              const allocated = cat?.allocatedAmount ?? 0;
              const actual = cat?.actualTotal ?? 0;
              const diff = cat?.variance.difference ?? 0;
              const overspent = cat?.variance.isOverspent ?? false;
              const pct =
                allocated > 0
                  ? Math.min(100, Math.max(0, (actual / allocated) * 100))
                  : actual > 0
                    ? 100
                    : 0;
              const shareOfIncome = cat?.shareOfIncome ?? 0;
              const isTransferred = Boolean(
                transfersDone[`${activeCycle.id}:${bank.id}`]
              );

              return (
                <div
                  key={bank.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    {/* Bank Card Header */}
                    <div
                      className={`bg-gradient-to-br ${bank.accentBg} p-4 text-white`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            {bank.categoryType === 'savings' ? (
                              <TrendingUp className="h-4 w-4" />
                            ) : (
                              <Building2 className="h-4 w-4" />
                            )}
                            <h2 className="text-base font-extrabold">
                              {bank.bankName}
                            </h2>
                          </div>
                          <p className="mt-0.5 text-[11px] text-white/85">
                            {bank.subtitle}
                          </p>
                        </div>
                        {bank.isPrimary ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold text-white">
                            <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                            Primary
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold text-white">
                            <Send className="h-3 w-3" />
                            From BOC
                          </span>
                        )}
                      </div>

                      <div className="mt-4">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
                          {bank.isPrimary
                            ? 'Keep for Wants'
                            : 'Transfer Amount'}
                        </div>
                        <div className="tabular-nums mt-0.5 text-2xl font-extrabold">
                          {formatCurrency(allocated, currency)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-white/85">
                          {formatPercent(shareOfIncome)} of monthly income
                          {bank.isPrimary && unallocatedInBoc > 0 && (
                            <span>
                              {' '}
                              (+{formatCurrency(unallocatedInBoc, currency)}{' '}
                              unallocated)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Bank Card Body */}
                    <div className="space-y-4 p-4">
                      <div className="flex items-center justify-between">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${bank.accentBadge}`}
                        >
                          {cat?.name ?? bank.categoryType}
                        </span>
                        {!bank.isPrimary && (
                          <button
                            type="button"
                            onClick={() => toggleTransferDone(bank.id)}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                              isTransferred
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {isTransferred ? (
                              <>
                                <CheckCircle2 className="h-3 w-3" />
                                Transferred
                              </>
                            ) : (
                              <>
                                <Circle className="h-3 w-3" />
                                Mark Sent
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {/* Usage Progress */}
                      <div>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            Actual:{' '}
                            <strong className="tabular-nums text-slate-900 dark:text-white">
                              {formatCurrency(actual, currency)}
                            </strong>
                          </span>
                          <span
                            className={`tabular-nums font-bold ${
                              overspent
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {formatCurrency(diff, currency, {
                              showPlusSign: true,
                            })}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full transition-all ${
                              overspent ? 'bg-red-600' : bank.barColor
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      {/* Subsections Breakdown */}
                      {cat && cat.subsections.length > 0 && (
                        <div className="space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Included Items
                          </div>
                          <ul className="space-y-1.5">
                            {cat.subsections.map((node) => (
                              <li
                                key={node.item.id}
                                className="flex items-center justify-between text-xs"
                              >
                                <span className="truncate pr-2 text-slate-700 dark:text-slate-300">
                                  {node.item.name}
                                </span>
                                <span className="tabular-nums shrink-0 font-semibold text-slate-900 dark:text-white">
                                  {formatCurrency(
                                    node.effectiveAllocated,
                                    currency
                                  )}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Footer Link to Category Budget */}
                  <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <Link
                      href={`/budget?category=${bank.categoryType}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E64C8] hover:underline dark:text-blue-300"
                    >
                      Manage {cat?.name ?? bank.categoryType}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </section>
        </>
      )}

      {activeSubTab === 'portfolio' && (
        <>
          {/* Portfolio KPI Summary */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Total Portfolio
              </div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-emerald-700 dark:text-emerald-400">
                {formatCurrency(portfolioTotals.totalValue, currency)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Fixed Deposits
              </div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-[#0F3D7A] dark:text-blue-300">
                {formatCurrency(portfolioTotals.fixedDeposits, currency)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Funds &amp; Savings
              </div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                {formatCurrency(portfolioTotals.fundsAndSavings, currency)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Accounts / FDs
              </div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                {portfolioTotals.count}
              </div>
            </div>
          </section>

          {/* Current Savings & Investments List */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PiggyBank className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Current Savings &amp; Investments
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Click any deposit or investment name to expand details,
                    deposits, and actions.
                  </p>
                </div>
              </div>

              {savingsHoldings.length > 0 && (() => {
                const allExpanded = savingsHoldings.every(
                  (h) => expandedHoldings[h.id]
                );
                return (
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<string, boolean> = {};
                      for (const h of savingsHoldings) {
                        next[h.id] = !allExpanded;
                      }
                      setExpandedHoldings(next);
                    }}
                    className="text-xs font-semibold text-[#1E64C8] hover:underline dark:text-blue-300"
                  >
                    {allExpanded ? 'Collapse All' : 'Expand All'}
                  </button>
                );
              })()}
            </div>

            {savingsHoldings.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {savingsHoldings.map((holding) => {
                  const isOpen = Boolean(expandedHoldings[holding.id]);
                  const share =
                    portfolioTotals.totalValue > 0
                      ? holding.currentAmount / portfolioTotals.totalValue
                      : 0;
                  const linkedLoans = loans.filter(
                    (l) => l.linkedHoldingId === holding.id
                  );
                  const linkedLoanRemaining = linkedLoans.reduce(
                    (s, l) => s + Math.max(0, l.principalAmount - l.paidAmount),
                    0
                  );
                  const netFdValue = Math.max(
                    0,
                    holding.currentAmount - linkedLoanRemaining
                  );
                  const depositCount = holding.deposits?.length ?? 0;

                  return (
                    <div
                      key={holding.id}
                      className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      {/* Collapsible Deposit Name Header */}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHoldings((prev) => ({
                            ...prev,
                            [holding.id]: !isOpen,
                          }))
                        }
                        className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-slate-100/70 dark:hover:bg-slate-800/70"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="shrink-0 text-slate-500 dark:text-slate-400">
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                {holding.name}
                              </h3>
                              {holding.institution && (
                                <span className="rounded-full bg-[#DBEAFE] px-2 py-0.5 text-[10px] font-bold text-[#0F3D7A] dark:bg-blue-950/70 dark:text-blue-200">
                                  {holding.institution}
                                </span>
                              )}
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                                {HOLDING_TYPE_LABELS[holding.holdingType]}
                              </span>
                              {depositCount > 0 && (
                                <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                                  {depositCount}{' '}
                                  {depositCount === 1 ? 'deposit' : 'deposits'}
                                </span>
                              )}
                              {linkedLoans.length > 0 && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                  {linkedLoans.length}{' '}
                                  {linkedLoans.length === 1 ? 'loan' : 'loans'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="tabular-nums text-base font-extrabold text-slate-900 dark:text-white">
                            {holding.currentAmount === 0
                              ? '-'
                              : formatCurrency(holding.currentAmount, currency)}
                          </div>
                          {portfolioTotals.totalValue > 0 && (
                            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              {formatPercent(share)}
                            </div>
                          )}
                        </div>
                      </button>

                      {/* Expanded Content */}
                      {isOpen && (
                        <div className="border-t border-slate-200 bg-white/70 p-4 dark:border-slate-700 dark:bg-slate-900/40">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                {holding.interestRate !== undefined &&
                                  holding.interestRate > 0 && (
                                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                      {holding.interestRate}% p.a.
                                    </span>
                                  )}
                                {holding.maturityDate && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                                    <Calendar className="h-3 w-3" />
                                    Matures{' '}
                                    {formatPrettyDate(holding.maturityDate)}
                                  </span>
                                )}
                                {linkedLoans.length > 0 &&
                                  holding.currentAmount > 0 && (
                                    <span className="tabular-nums rounded-full bg-amber-100/80 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                      Net after loan:{' '}
                                      {formatCurrency(netFdValue, currency)}
                                    </span>
                                  )}
                              </div>

                              {holding.note && (
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {holding.note}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjustAmountInput('');
                                  setFdNameInput('');
                                  setFdRateInput('');
                                  setFdMaturityInput('');
                                  setFdNoteInput('');
                                  setAdjustHoldingModal({
                                    holdingId: holding.id,
                                    kind: 'add',
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-100 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Add Amount
                              </button>
                              <button
                                type="button"
                                disabled={holding.currentAmount <= 0}
                                onClick={() => {
                                  setAdjustAmountInput('');
                                  setWithdrawPurposeInput('');
                                  setWithdrawDepositId(
                                    holding.deposits &&
                                      holding.deposits.length > 0
                                      ? holding.deposits[0].id
                                      : ''
                                  );
                                  setAdjustHoldingModal({
                                    holdingId: holding.id,
                                    kind: 'withdraw',
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-xl bg-amber-100 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-amber-950/60 dark:text-amber-200 dark:hover:bg-amber-950"
                              >
                                <Minus className="h-3.5 w-3.5" />
                                Withdraw
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditHoldingModal(holding)}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                title="Delete holding"
                                onClick={() => deleteSavingsHolding(holding.id)}
                                className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                      {/* Deposit / Investment Entries List */}
                      {holding.deposits && holding.deposits.length > 0 && (
                        <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                            <PiggyBank className="h-3.5 w-3.5" />
                            Deposits ({holding.deposits.length})
                          </div>
                            <div className="space-y-1.5">
                              {holding.deposits.map((dep) => (
                                <div
                                  key={dep.id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/70 bg-white px-3 py-2 text-xs dark:border-emerald-900/50 dark:bg-slate-900"
                                >
                                  <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-bold text-slate-900 dark:text-white">
                                        {dep.name}
                                      </span>
                                      {dep.interestRate !== undefined &&
                                        dep.interestRate > 0 && (
                                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                            {dep.interestRate}% p.a.
                                          </span>
                                        )}
                                      {dep.maturityDate && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                          <Calendar className="h-3 w-3" />
                                          Matures{' '}
                                          {formatPrettyDate(dep.maturityDate)}
                                        </span>
                                      )}
                                    </div>
                                    {dep.note && (
                                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                        {dep.note}
                                      </p>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="tabular-nums font-extrabold text-emerald-700 dark:text-emerald-400">
                                      {formatCurrency(dep.amount, currency)}
                                    </span>
                                    <button
                                      type="button"
                                      title="Delete deposit"
                                      onClick={() =>
                                        deleteFixedDepositEntry(
                                          holding.id,
                                          dep.id
                                        )
                                      }
                                      className="rounded-lg p-1 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                      {/* Withdrawal History */}
                      {holding.withdrawals &&
                        holding.withdrawals.length > 0 && (
                          <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700">
                            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                              <Minus className="h-3.5 w-3.5" />
                              Withdrawals ({holding.withdrawals.length})
                            </div>
                            <div className="space-y-1.5">
                              {holding.withdrawals.map((wd) => (
                                <div
                                  key={wd.id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200/70 bg-white px-3 py-2 text-xs dark:border-rose-900/50 dark:bg-slate-900"
                                >
                                  <div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-bold text-slate-900 dark:text-white">
                                        {wd.purpose}
                                      </span>
                                      {wd.depositName && (
                                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                          {wd.depositName}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-400">
                                      {formatPrettyDate(wd.withdrawnDate)}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="tabular-nums font-extrabold text-rose-600 dark:text-rose-400">
                                      -{formatCurrency(wd.amount, currency)}
                                    </span>
                                    <button
                                      type="button"
                                      title="Reverse withdrawal"
                                      onClick={() =>
                                        deleteHoldingWithdrawal(
                                          holding.id,
                                          wd.id
                                        )
                                      }
                                      className="rounded-lg p-1 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                      {/* Loans Against This Fixed Deposit */}
                      {linkedLoans.length > 0 && (
                        <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                            <Landmark className="h-3.5 w-3.5" />
                            Loans Against This Fixed Deposit ({linkedLoans.length})
                          </div>
                          {linkedLoans.map((loan) => {
                            const remaining = Math.max(
                              0,
                              loan.principalAmount - loan.paidAmount
                            );
                            const pct =
                              loan.principalAmount > 0
                                ? Math.min(
                                    100,
                                    Math.max(
                                      0,
                                      (loan.paidAmount / loan.principalAmount) *
                                        100
                                    )
                                  )
                                : loan.paidAmount > 0
                                  ? 100
                                  : 0;
                            const paidOff =
                              loan.principalAmount > 0 &&
                              loan.paidAmount >= loan.principalAmount;

                            return (
                              <div
                                key={loan.id}
                                className="rounded-xl border border-amber-200/80 bg-white p-3 dark:border-amber-900/50 dark:bg-slate-900"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                                        {loan.name}
                                      </span>
                                      {loan.interestRate !== undefined &&
                                        loan.interestRate > 0 && (
                                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                            {loan.interestRate}% APR
                                          </span>
                                        )}
                                      {paidOff && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                                          <CheckCircle2 className="h-3 w-3" />
                                          Paid Off
                                        </span>
                                      )}
                                    </div>
                                    <div className="tabular-nums mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                      <span>
                                        Loan:{' '}
                                        <strong className="text-slate-800 dark:text-slate-100">
                                          {formatCurrency(
                                            loan.principalAmount,
                                            currency
                                          )}
                                        </strong>
                                      </span>
                                      <span>
                                        Repaid:{' '}
                                        <strong className="text-emerald-700 dark:text-emerald-400">
                                          {formatCurrency(
                                            loan.paidAmount,
                                            currency
                                          )}
                                        </strong>
                                      </span>
                                      <span>
                                        Remaining:{' '}
                                        <strong className="text-amber-700 dark:text-amber-400">
                                          {formatCurrency(remaining, currency)}
                                        </strong>
                                      </span>
                                      {loan.monthlyInstallment > 0 && (
                                        <span>
                                          Monthly:{' '}
                                          <strong className="text-slate-800 dark:text-slate-100">
                                            {formatCurrency(
                                              loan.monthlyInstallment,
                                              currency
                                            )}
                                          </strong>
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPaymentLoanId(loan.id);
                                        setPaymentAmount(
                                          loan.monthlyInstallment > 0
                                            ? String(loan.monthlyInstallment)
                                            : ''
                                        );
                                        setPaymentNote('');
                                      }}
                                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300"
                                    >
                                      <Receipt className="h-3 w-3" />
                                      Pay
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditLoanModal(loan)}
                                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                      <Edit3 className="h-3 w-3" />
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      title="Delete loan"
                                      onClick={() => deleteLoan(loan.id)}
                                      className="rounded-lg p-1 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      paidOff ? 'bg-emerald-600' : 'bg-amber-500'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No savings or investments recorded yet. Click{' '}
                <strong>Add Savings / Investment</strong> to enter your Fixed
                Deposits or funds.
              </div>
            )}
          </section>
        </>
      )}

      {activeSubTab === 'cards' && (
        <>
          {/* Credit Cards KPI Summary */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Total Credit Limit
              </div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                {formatCurrency(cardTotals.totalLimit, currency)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Current Outstanding
              </div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-amber-700 dark:text-amber-400">
                {formatCurrency(cardTotals.totalBalance, currency)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Available Credit
              </div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-emerald-700 dark:text-emerald-400">
                {formatCurrency(cardTotals.available, currency)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Credit Utilization
              </div>
              <div
                className={`tabular-nums mt-1 text-xl font-extrabold ${
                  cardTotals.utilization > 0.7
                    ? 'text-red-600 dark:text-red-400'
                    : cardTotals.utilization > 0.3
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatPercent(cardTotals.utilization)}
              </div>
            </div>
          </section>

          {/* Credit Cards List */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4.5 w-4.5 text-[#0F3D7A] dark:text-blue-300" />
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    My Credit Cards
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Track credit limits, outstanding balances, due dates, and
                    card spends or payments.
                  </p>
                </div>
              </div>
            </div>

            {creditCards.length > 0 ? (
              <div className="mt-4 space-y-3">
                {creditCards.map((card) => {
                  const available = Math.max(
                    0,
                    card.creditLimit - card.currentBalance
                  );
                  const utilPct =
                    card.creditLimit > 0
                      ? Math.min(
                          100,
                          Math.max(
                            0,
                            (card.currentBalance / card.creditLimit) * 100
                          )
                        )
                      : card.currentBalance > 0
                        ? 100
                        : 0;
                  const utilColor =
                    utilPct > 70
                      ? 'bg-red-600'
                      : utilPct > 30
                        ? 'bg-amber-500'
                        : 'bg-emerald-600';

                  return (
                    <div
                      key={card.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            {card.bank ? (
                              <>
                                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                                  {card.bank}
                                </h3>
                                <span className="rounded-full bg-[#DBEAFE] px-2.5 py-0.5 text-[11px] font-bold text-[#0F3D7A] dark:bg-blue-950/70 dark:text-blue-200">
                                  {card.name}
                                </span>
                              </>
                            ) : (
                              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                                {card.name}
                              </h3>
                            )}
                            {card.last4 && (
                              <span className="tabular-nums rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                                •••• {card.last4}
                              </span>
                            )}
                            {card.statementDay && (
                              <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                                Statement Day {card.statementDay}
                              </span>
                            )}
                            {card.dueDay && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                Due Day {card.dueDay}
                              </span>
                            )}
                          </div>

                          <div className="tabular-nums mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            <span>
                              Used:{' '}
                              <strong className="text-amber-700 dark:text-amber-400">
                                {formatCurrency(card.currentBalance, currency)}
                              </strong>{' '}
                              /{' '}
                              <strong className="text-slate-800 dark:text-slate-100">
                                {formatCurrency(card.creditLimit, currency)}
                              </strong>
                            </span>
                            <span>
                              Available:{' '}
                              <strong className="text-emerald-700 dark:text-emerald-400">
                                {formatCurrency(available, currency)}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={available <= 0}
                            onClick={() => {
                              setCardTxAmount('');
                              setCardTxNote('');
                              setCardTxModal({
                                cardId: card.id,
                                kind: 'claim',
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-xl bg-[#DBEAFE] px-2.5 py-1.5 text-xs font-semibold text-[#0F3D7A] hover:bg-blue-200 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-blue-950/70 dark:text-blue-200 dark:hover:bg-blue-950"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            Claim
                          </button>
                          <button
                            type="button"
                            disabled={card.currentBalance <= 0}
                            onClick={() => {
                              setCardTxAmount('');
                              setCardTxNote('');
                              setCardTxModal({
                                cardId: card.id,
                                kind: 'payment',
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-100 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-emerald-950/70 dark:text-emerald-300"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            Pay Card
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditCardModal(card)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            title="Delete credit card"
                            onClick={() => deleteCreditCard(card.id)}
                            className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Utilization Progress Bar */}
                      <div className="mt-3">
                        <div className="mb-1 flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span>Limit Utilization</span>
                          <span className="tabular-nums font-semibold">
                            {Math.round(utilPct)}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${utilColor}`}
                            style={{ width: `${utilPct}%` }}
                          />
                        </div>
                      </div>

                      {/* Recent Card Transactions */}
                      {card.transactions.length > 0 && (
                        <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 dark:border-slate-700">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Recent Activity ({card.transactions.length})
                          </div>
                          {card.transactions.slice(0, 5).map((tx) => (
                            <div
                              key={tx.id}
                              className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs dark:bg-slate-900"
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                                    {tx.note}
                                  </span>
                                  {tx.minimumAmount !== undefined &&
                                    tx.minimumAmount > 0 && (
                                      <span className="tabular-nums rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                        Min:{' '}
                                        {formatCurrency(
                                          tx.minimumAmount,
                                          currency
                                        )}
                                      </span>
                                    )}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {formatPrettyDate(tx.date)} •{' '}
                                  {tx.kind === 'claim'
                                    ? 'Claimed'
                                    : tx.kind === 'spend'
                                      ? 'Spend'
                                      : 'Payment'}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`tabular-nums font-bold ${
                                    tx.kind === 'payment'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  {tx.kind === 'payment' ? '-' : '+'}
                                  {formatCurrency(tx.amount, currency)}
                                </span>
                                <button
                                  type="button"
                                  title="Delete transaction"
                                  onClick={() =>
                                    deleteCreditCardTransaction(card.id, tx.id)
                                  }
                                  className="rounded-lg p-1 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No credit cards added yet. Click{' '}
                <strong>Add Credit Card</strong> to track your card limit,
                balance, and due date.
              </div>
            )}
          </section>
        </>
      )}

      {activeSubTab === 'loans' && (
        <>
          {/* Loans KPI Summary */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Total Principal
              </div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                {formatCurrency(loanTotals.totalPrincipal, currency)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Total Repaid
              </div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-emerald-700 dark:text-emerald-400">
                {formatCurrency(loanTotals.totalPaid, currency)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Remaining Balance
              </div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-amber-700 dark:text-amber-400">
                {formatCurrency(loanTotals.totalRemaining, currency)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Monthly Installments
              </div>
              <div className="tabular-nums mt-1 text-xl font-extrabold text-[#0F3D7A] dark:text-blue-300">
                {formatCurrency(loanTotals.monthlyInstallments, currency)}
              </div>
            </div>
          </section>

          {/* Loans List Section */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Landmark className="h-4.5 w-4.5 text-[#0F3D7A] dark:text-blue-300" />
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Active &amp; Paid Loans
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Track loan balances, monthly installments, and repayment
                    progress.
                  </p>
                </div>
              </div>
            </div>

            {loans.length > 0 ? (
              <div className="mt-4 space-y-3">
                {loans.map((loan) => {
                  const remaining = Math.max(
                    0,
                    loan.principalAmount - loan.paidAmount
                  );
                  const pct =
                    loan.principalAmount > 0
                      ? Math.min(
                          100,
                          Math.max(
                            0,
                            (loan.paidAmount / loan.principalAmount) * 100
                          )
                        )
                      : loan.paidAmount > 0
                        ? 100
                        : 0;
                  const paidOff =
                    loan.principalAmount > 0 &&
                    loan.paidAmount >= loan.principalAmount;

                  return (
                    <div
                      key={loan.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                              {loan.name}
                            </h3>
                            {loan.lender && (
                              <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                                {loan.lender}
                              </span>
                            )}
                            {loan.linkedHoldingId && (() => {
                              const fd = savingsHoldings.find(
                                (h) => h.id === loan.linkedHoldingId
                              );
                              return fd ? (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                                  Against FD: {fd.name}
                                </span>
                              ) : null;
                            })()}
                            {loan.interestRate !== undefined &&
                              loan.interestRate > 0 && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                  {loan.interestRate}% APR
                                </span>
                              )}
                            {loan.dueDay && (
                              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-[#0F3D7A] dark:bg-blue-950/70 dark:text-blue-200">
                                Due: {loan.dueDay}{' '}
                                {loan.dueDay === 1 ? 'month' : 'months'}
                              </span>
                            )}
                            {paidOff && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                                <CheckCircle2 className="h-3 w-3" />
                                Paid Off
                              </span>
                            )}
                          </div>

                          <div className="tabular-nums mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            <span>
                              Repaid:{' '}
                              <strong className="text-emerald-700 dark:text-emerald-400">
                                {formatCurrency(loan.paidAmount, currency)}
                              </strong>{' '}
                              /{' '}
                              <strong className="text-slate-800 dark:text-slate-100">
                                {formatCurrency(loan.principalAmount, currency)}
                              </strong>
                            </span>
                            <span>
                              Remaining:{' '}
                              <strong className="text-amber-700 dark:text-amber-400">
                                {formatCurrency(remaining, currency)}
                              </strong>
                            </span>
                            {loan.monthlyInstallment > 0 && (
                              <span>
                                Monthly:{' '}
                                <strong className="text-slate-800 dark:text-slate-100">
                                  {formatCurrency(
                                    loan.monthlyInstallment,
                                    currency
                                  )}
                                </strong>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditLoanModal(loan)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            title="Delete loan"
                            onClick={() => deleteLoan(loan.id)}
                            className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Repayment Progress Bar */}
                      <div className="mt-3">
                        <div className="mb-1 flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span>Repayment Progress</span>
                          <span className="tabular-nums font-semibold">
                            {Math.round(pct)}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              paidOff ? 'bg-emerald-600' : 'bg-amber-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No loans tracked yet. Click <strong>Add Loan</strong> to record
                a loan, monthly installment, and repayment progress.
              </div>
            )}
          </section>
        </>
      )}

      {/* Add Deposit / Withdraw Modal for Savings & Investments */}
      <Modal
        open={Boolean(adjustHoldingModal)}
        onClose={() => setAdjustHoldingModal(null)}
        title={
          adjustHoldingModal?.kind === 'withdraw'
            ? 'Withdraw Amount'
            : 'Add Deposit'
        }
        subtitle={
          adjustHoldingModal
            ? savingsHoldings.find((h) => h.id === adjustHoldingModal.holdingId)
                ?.name ?? ''
            : ''
        }
      >
        {adjustHoldingModal &&
          (() => {
            const target = savingsHoldings.find(
              (h) => h.id === adjustHoldingModal.holdingId
            );
            if (!target) return null;
            const isAddDeposit = adjustHoldingModal.kind === 'add';
            const hasSubDeposits =
              adjustHoldingModal.kind === 'withdraw' &&
              Boolean(target.deposits && target.deposits.length > 0);
            const selectedSubDeposit = hasSubDeposits
              ? (target.deposits ?? []).find((d) => d.id === withdrawDepositId) ??
                (target.deposits ?? [])[0]
              : undefined;
            const availableBalance =
              adjustHoldingModal.kind === 'withdraw' && selectedSubDeposit
                ? selectedSubDeposit.amount
                : target.currentAmount;
            const enteredAmt = parseNonNegativeNumber(adjustAmountInput);
            const exceedsBalance =
              adjustHoldingModal.kind === 'withdraw' &&
              enteredAmt > availableBalance;
            const previewBalance =
              adjustHoldingModal.kind === 'add'
                ? target.currentAmount + enteredAmt
                : Math.max(0, availableBalance - enteredAmt);

            return (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (enteredAmt <= 0 || exceedsBalance) return;
                  if (isAddDeposit) {
                    if (!fdNameInput.trim()) return;
                    addFixedDepositEntry(target.id, {
                      name: fdNameInput.trim(),
                      amount: enteredAmt,
                      interestRate: fdRateInput.trim()
                        ? parseNonNegativeNumber(fdRateInput)
                        : undefined,
                      maturityDate: fdMaturityInput.trim() || null,
                      note: fdNoteInput.trim() || undefined,
                    });
                  } else {
                    if (
                      adjustHoldingModal.kind === 'withdraw' &&
                      !withdrawPurposeInput.trim()
                    ) {
                      return;
                    }
                    adjustSavingsHoldingAmount(
                      target.id,
                      enteredAmt,
                      adjustHoldingModal.kind,
                      adjustHoldingModal.kind === 'withdraw'
                        ? withdrawPurposeInput.trim()
                        : undefined,
                      adjustHoldingModal.kind === 'withdraw'
                        ? selectedSubDeposit?.id ?? null
                        : null
                    );
                  }
                  setAdjustHoldingModal(null);
                }}
              >
                {adjustHoldingModal.kind === 'withdraw' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Deposit Name
                    </label>
                    {hasSubDeposits ? (
                      <select
                        value={selectedSubDeposit?.id ?? ''}
                        onChange={(e) => setWithdrawDepositId(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                      >
                        {(target.deposits ?? []).map((dep) => (
                          <option key={dep.id} value={dep.id}>
                            {dep.name} ({formatCurrency(dep.amount, currency)})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        value={target.id}
                        onChange={(e) => {
                          const nextHolding = savingsHoldings.find(
                            (h) => h.id === e.target.value
                          );
                          if (!nextHolding) return;
                          setWithdrawDepositId(
                            nextHolding.deposits &&
                              nextHolding.deposits.length > 0
                              ? nextHolding.deposits[0].id
                              : ''
                          );
                          setAdjustHoldingModal({
                            holdingId: nextHolding.id,
                            kind: 'withdraw',
                          });
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                      >
                        {savingsHoldings
                          .filter((h) => h.currentAmount > 0)
                          .map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.name} ({formatCurrency(h.currentAmount, currency)})
                            </option>
                          ))}
                      </select>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-700 dark:bg-slate-800/60">
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    {selectedSubDeposit
                      ? `${selectedSubDeposit.name} Balance`
                      : 'Current Balance'}
                  </span>
                  <span className="tabular-nums font-extrabold text-slate-900 dark:text-white">
                    {formatCurrency(availableBalance, currency)}
                  </span>
                </div>

                {isAddDeposit && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Deposit Name
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      placeholder={
                        target.holdingType === 'fixed_deposit'
                          ? 'e.g., 1-Year FD, Emergency FD, FD #1'
                          : 'e.g., Income Fund, Equity Fund, Dec Deposit'
                      }
                      value={fdNameInput}
                      onChange={(e) => setFdNameInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {adjustHoldingModal.kind === 'withdraw'
                      ? 'Amount to Withdraw'
                      : 'Deposit Amount'}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    autoFocus={!isAddDeposit}
                    placeholder="e.g., 10000"
                    value={adjustAmountInput}
                    onChange={(e) => {
                      const clean = sanitizeNonNegativeNumericInput(
                        e.target.value
                      );
                      if (clean !== null) setAdjustAmountInput(clean);
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                  {exceedsBalance && (
                    <p className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">
                      Cannot withdraw more than the current balance.
                    </p>
                  )}
                </div>

                {adjustHoldingModal.kind === 'withdraw' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Purpose of Withdrawal
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., Medical expense, Tuition fee, Home repair"
                      value={withdrawPurposeInput}
                      onChange={(e) => setWithdrawPurposeInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                )}

                {isAddDeposit && (
                  <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Interest Rate % p.a. (optional)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="e.g., 10.5"
                          value={fdRateInput}
                          onChange={(e) => {
                            const clean = sanitizeNonNegativeNumericInput(
                              e.target.value
                            );
                            if (clean !== null) setFdRateInput(clean);
                          }}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Maturity Date (optional)
                        </label>
                        <input
                          type="date"
                          value={fdMaturityInput}
                          onChange={(e) => setFdMaturityInput(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Note (optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g., Monthly deposit or auto-renewal"
                        value={fdNoteInput}
                        onChange={(e) => setFdNoteInput(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                  </>
                )}

                {enteredAmt > 0 && !exceedsBalance && (
                  <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-[#DBEAFE]/40 px-3.5 py-2.5 text-xs dark:border-blue-900 dark:bg-blue-950/40">
                    <span className="font-semibold text-[#0F3D7A] dark:text-blue-200">
                      New Balance
                    </span>
                    <span className="tabular-nums font-extrabold text-[#0F3D7A] dark:text-blue-200">
                      {formatCurrency(previewBalance, currency)}
                    </span>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustHoldingModal(null)}
                    className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      enteredAmt <= 0 ||
                      exceedsBalance ||
                      (isAddDeposit && !fdNameInput.trim()) ||
                      (adjustHoldingModal.kind === 'withdraw' &&
                        !withdrawPurposeInput.trim())
                    }
                    className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                      adjustHoldingModal.kind === 'withdraw'
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-emerald-700 hover:bg-emerald-600'
                    }`}
                  >
                    {adjustHoldingModal.kind === 'withdraw'
                      ? 'Confirm Withdrawal'
                      : 'Add Deposit'}
                  </button>
                </div>
              </form>
            );
          })()}
      </Modal>

      {/* Add / Edit Savings & Investment Holding Modal */}
      <Modal
        open={Boolean(holdingFormModal)}
        onClose={() => setHoldingFormModal(null)}
        title={
          holdingFormModal?.mode === 'edit'
            ? holdTypeInput === 'fixed_deposit'
              ? 'Edit Fixed Deposit'
              : 'Edit Savings / Investment'
            : holdTypeInput === 'fixed_deposit'
              ? 'Add Deposit'
              : 'Add Savings / Investment'
        }
        subtitle={
          holdTypeInput === 'fixed_deposit'
            ? 'Enter the deposit name, bank/institution, amount, rate, and maturity date.'
            : 'Record your current Fixed Deposits, Mutual Funds, Income Funds, or Savings Accounts.'
        }
      >
        {holdingFormModal && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!holdNameInput.trim()) return;
              const payload = {
                name: holdNameInput.trim(),
                institution: holdInstInput.trim(),
                holdingType: holdTypeInput,
                currentAmount: parseNonNegativeNumber(holdAmountInput),
                interestRate: holdRateInput.trim()
                  ? parseNonNegativeNumber(holdRateInput)
                  : undefined,
                maturityDate: holdMaturityInput.trim() || null,
                note: holdNoteInput.trim() || undefined,
              };
              if (holdingFormModal.mode === 'edit') {
                updateSavingsHolding(holdingFormModal.holding.id, payload);
              } else {
                addSavingsHolding(payload);
              }
              setHoldingFormModal(null);
            }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {holdTypeInput === 'fixed_deposit'
                    ? 'Deposit Name'
                    : 'Investment / Account Name'}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder={
                    holdTypeInput === 'fixed_deposit'
                      ? 'e.g., 1-Year FD, Emergency FD, FD #1'
                      : 'e.g., Softlogic Income Fund'
                  }
                  value={holdNameInput}
                  onChange={(e) => setHoldNameInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Bank / Institution
                </label>
                <input
                  type="text"
                  list="institution-presets"
                  placeholder="e.g., Dialog Finance, Sampath Bank"
                  value={holdInstInput}
                  onChange={(e) => setHoldInstInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <datalist id="institution-presets">
                  <option value="Dialog Finance" />
                  <option value="Sampath Bank" />
                  <option value="Softlogic Investment" />
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Type
                </label>
                <select
                  value={holdTypeInput}
                  onChange={(e) =>
                    setHoldTypeInput(e.target.value as HoldingType)
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {(Object.keys(HOLDING_TYPE_LABELS) as HoldingType[]).map(
                    (key) => (
                      <option key={key} value={key}>
                        {HOLDING_TYPE_LABELS[key]}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Current Amount
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="e.g., 100000"
                  value={holdAmountInput}
                  onChange={(e) => {
                    const clean = sanitizeNonNegativeNumericInput(
                      e.target.value
                    );
                    if (clean !== null) setHoldAmountInput(clean);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Interest Rate % p.a. (optional)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="e.g., 10.5"
                  value={holdRateInput}
                  onChange={(e) => {
                    const clean = sanitizeNonNegativeNumericInput(
                      e.target.value
                    );
                    if (clean !== null) setHoldRateInput(clean);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Maturity Date (optional)
                </label>
                <input
                  type="date"
                  value={holdMaturityInput}
                  onChange={(e) => setHoldMaturityInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Note (optional)
              </label>
              <input
                type="text"
                placeholder="e.g., 12-month FD auto-renewal"
                value={holdNoteInput}
                onChange={(e) => setHoldNoteInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setHoldingFormModal(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
              >
                {holdingFormModal.mode === 'edit' ? 'Save Changes' : 'Add'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Add / Edit Credit Card Modal */}
      <Modal
        open={Boolean(cardFormModal)}
        onClose={() => setCardFormModal(null)}
        title={
          cardFormModal?.mode === 'edit'
            ? 'Edit Credit Card'
            : 'Add Credit Card'
        }
        subtitle="Enter your credit card limit, current outstanding balance, and billing dates."
      >
        {cardFormModal && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!ccNameInput.trim()) return;
              const payload = {
                name: ccNameInput.trim(),
                bank: ccBankInput.trim(),
                creditLimit: parseNonNegativeNumber(ccLimitInput),
                currentBalance: parseNonNegativeNumber(ccBalanceInput),
                statementDay: ccStatementDayInput.trim()
                  ? Math.min(
                      31,
                      Math.max(1, Math.floor(Number(ccStatementDayInput)))
                    )
                  : null,
                dueDay: ccDueDayInput.trim()
                  ? Math.min(31, Math.max(1, Math.floor(Number(ccDueDayInput))))
                  : null,
                last4: ccLast4Input.trim() || undefined,
              };
              if (cardFormModal.mode === 'edit') {
                updateCreditCard(cardFormModal.card.id, payload);
              } else {
                addCreditCard(payload);
              }
              setCardFormModal(null);
            }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Card Name
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="e.g., Sampath Visa Platinum"
                  value={ccNameInput}
                  onChange={(e) => setCcNameInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Bank
                </label>
                <input
                  type="text"
                  placeholder="e.g., Sampath Bank, BOC Bank"
                  value={ccBankInput}
                  onChange={(e) => setCcBankInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Credit Limit
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="e.g., 150000"
                  value={ccLimitInput}
                  onChange={(e) => {
                    const clean = sanitizeNonNegativeNumericInput(
                      e.target.value
                    );
                    if (clean !== null) setCcLimitInput(clean);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Current Outstanding
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={ccBalanceInput}
                  onChange={(e) => {
                    const clean = sanitizeNonNegativeNumericInput(
                      e.target.value
                    );
                    if (clean !== null) setCcBalanceInput(clean);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Statement Day (1–31)
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  placeholder="e.g., 15"
                  value={ccStatementDayInput}
                  onChange={(e) => setCcStatementDayInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Due Day (1–31)
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  placeholder="e.g., 5"
                  value={ccDueDayInput}
                  onChange={(e) => setCcDueDayInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Last 4 Digits (opt.)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="e.g., 4821"
                  value={ccLast4Input}
                  onChange={(e) =>
                    setCcLast4Input(e.target.value.replace(/\D/g, '').slice(0, 4))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCardFormModal(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
              >
                {cardFormModal.mode === 'edit'
                  ? 'Save Changes'
                  : 'Add Credit Card'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Credit Card Claim / Payment Modal */}
      <Modal
        open={Boolean(cardTxModal)}
        onClose={() => setCardTxModal(null)}
        title={
          cardTxModal?.kind === 'payment'
            ? 'Pay Credit Card'
            : cardTxModal?.kind === 'claim'
              ? 'Claim from Credit Card'
              : 'Log Credit Card Spend'
        }
        subtitle={
          cardTxModal
            ? creditCards.find((c) => c.id === cardTxModal.cardId)?.name ?? ''
            : ''
        }
      >
        {cardTxModal &&
          (() => {
            const target = creditCards.find((c) => c.id === cardTxModal.cardId);
            if (!target) return null;
            const isSampathCard =
              target.bank.toLowerCase().includes('sampath') ||
              target.name.toLowerCase().includes('sampath');
            const availableCredit = Math.max(
              0,
              target.creditLimit - target.currentBalance
            );
            const enteredAmt = parseNonNegativeNumber(cardTxAmount);
            const calculatedMinAmt =
              cardTxModal.kind === 'claim' && isSampathCard && enteredAmt > 0
                ? Math.round(enteredAmt * 0.05)
                : undefined;
            const exceedsAvailable =
              cardTxModal.kind === 'claim' &&
              target.creditLimit > 0 &&
              enteredAmt > availableCredit;
            const previewOutstanding =
              cardTxModal.kind === 'payment'
                ? Math.max(0, target.currentBalance - enteredAmt)
                : target.currentBalance + enteredAmt;
            const previewAvailable = Math.max(
              0,
              target.creditLimit - previewOutstanding
            );

            return (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (enteredAmt <= 0 || exceedsAvailable) {
                    return;
                  }
                  addCreditCardTransaction(
                    target.id,
                    cardTxModal.kind,
                    enteredAmt,
                    cardTxNote.trim(),
                    calculatedMinAmt
                  );
                  setCardTxModal(null);
                }}
              >
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/60">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Current Outstanding
                    </div>
                    <div className="tabular-nums mt-0.5 font-extrabold text-slate-900 dark:text-white">
                      {formatCurrency(target.currentBalance, currency)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/60">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Available Credit
                    </div>
                    <div className="tabular-nums mt-0.5 font-extrabold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(availableCredit, currency)}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {cardTxModal.kind === 'claim'
                      ? 'Amount to Claim'
                      : 'Amount'}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    autoFocus
                    placeholder="e.g., 5000"
                    value={cardTxAmount}
                    onChange={(e) => {
                      const clean = sanitizeNonNegativeNumericInput(
                        e.target.value
                      );
                      if (clean !== null) setCardTxAmount(clean);
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                  {exceedsAvailable && (
                    <p className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">
                      Cannot claim more than your available credit (
                      {formatCurrency(availableCredit, currency)}).
                    </p>
                  )}
                </div>

                {cardTxModal.kind === 'claim' && isSampathCard && (
                  <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs dark:border-amber-900/60 dark:bg-amber-950/30">
                    <div>
                      <div className="font-semibold text-amber-900 dark:text-amber-200">
                        Minimum Amount (Sampath Bank)
                      </div>
                      <div className="text-[11px] text-amber-700/90 dark:text-amber-300/80">
                        Auto-calculated at 5% of claimed amount
                      </div>
                    </div>
                    <span className="tabular-nums text-sm font-extrabold text-amber-900 dark:text-amber-200">
                      {calculatedMinAmt
                        ? formatCurrency(calculatedMinAmt, currency)
                        : '-'}
                    </span>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Note / Purpose
                  </label>
                  <input
                    type="text"
                    placeholder={
                      cardTxModal.kind === 'claim'
                        ? 'e.g., Cash claim, Purchase, Installment'
                        : cardTxModal.kind === 'spend'
                          ? 'e.g., Supermarket, Online purchase'
                          : 'e.g., Monthly bill settlement'
                    }
                    value={cardTxNote}
                    onChange={(e) => setCardTxNote(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                {enteredAmt > 0 && !exceedsAvailable && (
                  <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-[#DBEAFE]/40 px-3.5 py-2.5 text-xs dark:border-blue-900 dark:bg-blue-950/40">
                    <span className="font-semibold text-[#0F3D7A] dark:text-blue-200">
                      Remaining Available Credit
                    </span>
                    <span className="tabular-nums font-extrabold text-[#0F3D7A] dark:text-blue-200">
                      {formatCurrency(previewAvailable, currency)}
                    </span>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCardTxModal(null)}
                    className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={enteredAmt <= 0 || exceedsAvailable}
                    className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                      cardTxModal.kind === 'payment'
                        ? 'bg-emerald-700 hover:bg-emerald-600'
                        : 'bg-[#0F3D7A] hover:bg-[#1E64C8]'
                    }`}
                  >
                    {cardTxModal.kind === 'payment'
                      ? 'Record Payment'
                      : cardTxModal.kind === 'claim'
                        ? 'Confirm Claim'
                        : 'Log Spend'}
                  </button>
                </div>
              </form>
            );
          })()}
      </Modal>

      {/* Add / Edit Loan Modal */}
      <Modal
        open={Boolean(loanFormModal)}
        onClose={() => setLoanFormModal(null)}
        title={loanFormModal?.mode === 'edit' ? 'Edit Loan' : 'Add Loan'}
        subtitle="Track loan principal, repaid balance, and monthly installment."
      >
        {loanFormModal &&
          (() => {
            const selectedDeposit = selectedBankDeposits.find(
              (d) => d.key === loanDepositKey
            );
            const maxLoanAmount = selectedDeposit
              ? Math.floor(selectedDeposit.amount * 0.9)
              : null;
            const enteredPrincipal = parseNonNegativeNumber(loanPrincipalInput);
            const enteredRate = loanRateInput.trim()
              ? parseNonNegativeNumber(loanRateInput)
              : 0;
            const enteredMonths = loanDueDayInput.trim()
              ? Math.max(1, Math.floor(Number(loanDueDayInput)))
              : 0;
            const calculatedInstallment = (() => {
              if (enteredPrincipal <= 0 || enteredMonths <= 0) return 0;
              const monthlyRate = enteredRate / 100 / 12;
              if (monthlyRate <= 0) {
                return Math.round(enteredPrincipal / enteredMonths);
              }
              const factor = Math.pow(1 + monthlyRate, enteredMonths);
              return Math.round(
                (enteredPrincipal * monthlyRate * factor) / (factor - 1)
              );
            })();
            const exceedsMaxLoan =
              maxLoanAmount !== null && enteredPrincipal > maxLoanAmount;

            return (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!loanNameInput.trim() || exceedsMaxLoan) return;
              const payload = {
                name: loanNameInput.trim(),
                lender: loanLenderInput.trim(),
                linkedHoldingId: loanLinkedHoldingId || null,
                principalAmount: enteredPrincipal,
                paidAmount: parseNonNegativeNumber(loanPaidInput),
                monthlyInstallment: calculatedInstallment,
                interestRate: loanRateInput.trim() ? enteredRate : undefined,
                dueDay: enteredMonths > 0 ? enteredMonths : null,
              };
              if (loanFormModal.mode === 'edit') {
                updateLoan(loanFormModal.loan.id, payload);
              } else {
                addLoan(payload);
              }
              setLoanFormModal(null);
            }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  1. Bank
                </label>
                <select
                  value={loanLenderInput}
                  onChange={(e) => {
                    const bank = e.target.value;
                    setLoanLenderInput(bank);
                    const bankDeps = getDepositsForBank(bank);
                    if (bankDeps.length > 0) {
                      setLoanDepositKey(bankDeps[0].key);
                      setLoanLinkedHoldingId(bankDeps[0].holdingId);
                      setLoanNameInput(bankDeps[0].name);
                    } else {
                      const bankFd = savingsHoldings.find(
                        (h) =>
                          h.holdingType === 'fixed_deposit' &&
                          h.institution.trim() === bank
                      );
                      setLoanDepositKey('');
                      setLoanLinkedHoldingId(bankFd?.id ?? '');
                      setLoanNameInput('');
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {fdBankOptions.map((bank) => (
                    <option key={bank} value={bank}>
                      {bank}
                    </option>
                  ))}
                  {loanLenderInput &&
                    !fdBankOptions.includes(loanLenderInput) && (
                      <option value={loanLenderInput}>{loanLenderInput}</option>
                    )}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  2. Deposit Name
                </label>
                <select
                  required
                  value={loanDepositKey}
                  onChange={(e) => {
                    const val = e.target.value;
                    const matched = selectedBankDeposits.find(
                      (d) => d.key === val
                    );
                    setLoanDepositKey(val);
                    if (matched) {
                      setLoanLinkedHoldingId(matched.holdingId);
                      setLoanNameInput(matched.name);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {selectedBankDeposits.length === 0 && (
                    <option value="">
                      No current deposits in {loanLenderInput || 'this bank'}
                    </option>
                  )}
                  {selectedBankDeposits.map((dep) => (
                    <option key={dep.key} value={dep.key}>
                      {dep.name} ({formatCurrency(dep.amount, currency)})
                    </option>
                  ))}
                  {loanDepositKey === '' && loanNameInput && (
                    <option value="">{loanNameInput}</option>
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Total Loan Amount
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="e.g., 250000"
                  value={loanPrincipalInput}
                  onChange={(e) => {
                    const clean = sanitizeNonNegativeNumericInput(
                      e.target.value
                    );
                    if (clean !== null) setLoanPrincipalInput(clean);
                  }}
                  className={`w-full rounded-xl border px-3 py-2 text-sm dark:bg-slate-800 ${
                    exceedsMaxLoan
                      ? 'border-red-400 focus:border-red-500 dark:border-red-700'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                />
                {maxLoanAmount !== null && !exceedsMaxLoan && (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Max eligible (90% of {selectedDeposit?.name}):{' '}
                    <strong className="tabular-nums text-slate-700 dark:text-slate-200">
                      {formatCurrency(maxLoanAmount, currency)}
                    </strong>
                  </p>
                )}
                {exceedsMaxLoan && maxLoanAmount !== null && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
                    Maximum loan allowed is 90% of {selectedDeposit?.name} (
                    {formatCurrency(maxLoanAmount, currency)}).
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Already Repaid
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={loanPaidInput}
                  onChange={(e) => {
                    const clean = sanitizeNonNegativeNumericInput(
                      e.target.value
                    );
                    if (clean !== null) setLoanPaidInput(clean);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Interest % (annual)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="e.g., 12.5"
                  value={loanRateInput}
                  onChange={(e) => {
                    const clean = sanitizeNonNegativeNumericInput(
                      e.target.value
                    );
                    if (clean !== null) setLoanRateInput(clean);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Due Months
                </label>
                <input
                  type="number"
                  min={1}
                  placeholder="e.g., 12"
                  value={loanDueDayInput}
                  onChange={(e) => setLoanDueDayInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-[#DBEAFE]/40 px-3.5 py-2.5 text-xs dark:border-blue-900 dark:bg-blue-950/40">
              <div>
                <div className="font-semibold text-[#0F3D7A] dark:text-blue-200">
                  Monthly Installment
                </div>
                <div className="text-[11px] text-[#0F3D7A]/80 dark:text-blue-300/80">
                  Auto-calculated from loan amount, interest %, and due months
                </div>
              </div>
              <span className="tabular-nums text-base font-extrabold text-[#0F3D7A] dark:text-blue-200">
                {calculatedInstallment > 0
                  ? formatCurrency(calculatedInstallment, currency)
                  : '-'}
              </span>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLoanFormModal(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  !loanNameInput.trim() ||
                  enteredPrincipal <= 0 ||
                  exceedsMaxLoan
                }
                className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loanFormModal.mode === 'edit' ? 'Save Changes' : 'Add Loan'}
              </button>
            </div>
          </form>
            );
          })()}
      </Modal>

      {/* Loan Payments Modal */}
      <Modal
        open={Boolean(activePaymentLoan)}
        onClose={() => setPaymentLoanId(null)}
        title={
          activePaymentLoan
            ? `Loan Payments • ${activePaymentLoan.name}`
            : 'Loan Payments'
        }
        subtitle="Log an installment or extra repayment. It automatically updates your repaid balance."
      >
        {activePaymentLoan && (
          <div className="space-y-4">
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const amt = parseNonNegativeNumber(paymentAmount);
                if (amt <= 0) return;
                addLoanPayment(activePaymentLoan.id, amt, paymentNote.trim());
                setPaymentAmount('');
                setPaymentNote('');
              }}
            >
              <input
                type="text"
                inputMode="decimal"
                required
                autoFocus
                placeholder="Amount"
                value={paymentAmount}
                onChange={(e) => {
                  const clean = sanitizeNonNegativeNumericInput(e.target.value);
                  if (clean !== null) setPaymentAmount(clean);
                }}
                className="w-28 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                type="text"
                placeholder="Note (e.g., Monthly EMI)"
                value={paymentNote}
                onChange={(e) => setPaymentNote(e.target.value)}
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
              >
                Log
              </button>
            </form>

            {activePaymentLoan.payments.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {activePaymentLoan.payments.map((pay) => (
                  <li
                    key={pay.id}
                    className="flex items-center justify-between py-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {pay.note || 'Loan Payment'}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {formatPrettyDate(pay.paidDate)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(pay.amount, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          deleteLoanPayment(activePaymentLoan.id, pay.id)
                        }
                        className="rounded-lg p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No logged payments yet for this loan.
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
