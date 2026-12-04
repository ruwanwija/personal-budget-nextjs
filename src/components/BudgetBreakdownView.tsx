'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  Edit3,
  Info,
  Plus,
  Receipt,
  Trash2,
  Utensils,
} from 'lucide-react';
import { Modal } from '@/components/Modal';
import { ShortfallReasonBox } from '@/components/ShortfallReasonBox';
import {
  formatCurrency,
  formatPercent,
  parseNonNegativeNumber,
  sanitizeNonNegativeNumericInput,
} from '@/domain/currencyFormatter';
import { evaluateSavingsShortfall } from '@/domain/shortfallValidator';
import {
  BudgetCategoryType,
  BudgetCycle,
  CurrencyFormatStyle,
} from '@/domain/types';
import {
  CategoryBudgetSummary,
  computeAllocationGuardrail,
  computeCategorySummaries,
  SubsectionNode,
} from '@/domain/varianceCalculator';
import { useBudgetStore } from '@/store/budgetStore';

interface BudgetBreakdownViewProps {
  cycle: BudgetCycle;
  readOnly?: boolean;
  categoryFilter?: BudgetCategoryType | null;
  defaultCollapsed?: boolean;
}

export function BudgetBreakdownView({
  cycle,
  readOnly = false,
  categoryFilter = null,
  defaultCollapsed = false,
}: BudgetBreakdownViewProps) {
  const {
    state,
    updateCategoryAllocation,
    updateSubsectionValues,
    addSubsection,
    renameSubsection,
    deleteSubsection,
    addSubsectionEntry,
    deleteSubsectionEntry,
    saveShortfallReason,
  } = useBudgetStore();

  const currency = state.preferences.currencyFormat;
  const isLocked = readOnly || cycle.isClosed;

  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>(
    {}
  );
  const [expandedSections, setExpandedSections] = useState<
    Record<string, boolean>
  >({});
  const [editCatModal, setEditCatModal] = useState<CategoryBudgetSummary | null>(
    null
  );
  const [catAllocInput, setCatAllocInput] = useState('');

  const [addSubModal, setAddSubModal] = useState<{
    categoryId: string;
    parentId: string | null;
    title: string;
  } | null>(null);
  const [newSubName, setNewSubName] = useState('');
  const [newSubAlloc, setNewSubAlloc] = useState('0');

  const [renameModal, setRenameModal] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [renameInput, setRenameInput] = useState('');

  const [entriesSubId, setEntriesSubId] = useState<string | null>(null);
  const [entryAmount, setEntryAmount] = useState('');
  const [entryNote, setEntryNote] = useState('');

  const suppTotal = useMemo(
    () => cycle.supplementaryIncomes.reduce((s, i) => s + i.amount, 0),
    [cycle.supplementaryIncomes]
  );
  const totalIncome = cycle.salaryAmount + suppTotal;

  const categories = useMemo(
    () =>
      computeCategorySummaries(cycle.categories, cycle.subsections, totalIncome),
    [cycle.categories, cycle.subsections, totalIncome]
  );

  const visibleCategories = useMemo(
    () =>
      categoryFilter
        ? categories.filter((c) => c.type === categoryFilter)
        : categories,
    [categories, categoryFilter]
  );

  const totalCategoryAllocated = useMemo(
    () => categories.reduce((s, c) => s + c.allocatedAmount, 0),
    [categories]
  );

  const guardrail = useMemo(
    () =>
      computeAllocationGuardrail(
        cycle.salaryAmount,
        suppTotal,
        totalCategoryAllocated
      ),
    [cycle.salaryAmount, suppTotal, totalCategoryAllocated]
  );

  const savingsCat = categories.find((c) => c.type === 'savings');
  const hasRecordedSavings =
    cycle.isClosed || (savingsCat?.actualTotal ?? 0) > 0;
  const shortfall = useMemo(
    () =>
      evaluateSavingsShortfall({
        allocatedSavings: savingsCat?.allocatedAmount ?? 0,
        actualSavings: savingsCat?.actualTotal ?? 0,
        reasonText: cycle.shortfallLog?.reasonText ?? '',
        hasRecordedActual: hasRecordedSavings,
      }),
    [savingsCat, cycle.shortfallLog, hasRecordedSavings]
  );

  const entriesSub = useMemo(
    () => cycle.subsections.find((s) => s.id === entriesSubId) ?? null,
    [cycle.subsections, entriesSubId]
  );

  const isParentExpanded = (id: string) => expandedParents[id] ?? true;
  const isSectionExpanded = (id: string) =>
    categoryFilter ? true : (expandedSections[id] ?? !defaultCollapsed);

  const allSectionsExpanded = visibleCategories.every((c) =>
    isSectionExpanded(c.id)
  );

  const toggleAllSections = () => {
    const nextState = !allSectionsExpanded;
    const updated: Record<string, boolean> = {};
    for (const c of visibleCategories) {
      updated[c.id] = nextState;
    }
    setExpandedSections(updated);
  };

  return (
    <div className="space-y-4">
      {/* Allocation Guardrail Banner */}
      <div
        className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold ${
          guardrail.isOverAllocated
            ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
            : guardrail.hasUnallocatedBalance
              ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
        }`}
      >
        {guardrail.isOverAllocated ? (
          <AlertCircle className="h-5 w-5 shrink-0" />
        ) : guardrail.hasUnallocatedBalance ? (
          <Info className="h-5 w-5 shrink-0" />
        ) : (
          <CheckCircle2 className="h-5 w-5 shrink-0" />
        )}
        <span>
          {guardrail.isOverAllocated
            ? `Category allocations exceed monthly income by ${formatCurrency(
                Math.abs(guardrail.unallocatedBalance),
                currency
              )}`
            : guardrail.hasUnallocatedBalance
              ? `Unallocated balance remaining: ${formatCurrency(
                  guardrail.unallocatedBalance,
                  currency
                )}`
              : `100% of ${formatCurrency(guardrail.totalIncome, currency)} monthly income allocated`}
        </span>
      </div>

      {/* Section-Wise Expand/Collapse All Bar (when viewing multiple sections) */}
      {!categoryFilter && visibleCategories.length > 1 && (
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Showing {visibleCategories.length} budget sections
          </span>
          <button
            type="button"
            onClick={toggleAllSections}
            className="text-xs font-semibold text-[#1E64C8] hover:underline dark:text-blue-300"
          >
            {allSectionsExpanded ? 'Collapse All Sections' : 'Expand All Sections'}
          </button>
        </div>
      )}

      {/* Category Cards */}
      {visibleCategories.map((cat) => {
        const diff = cat.variance.difference;
        const overspent = cat.variance.isOverspent;
        const sectionOpen = isSectionExpanded(cat.id);
        return (
          <section
            key={cat.id}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            {/* Category Header */}
            <div
              className={`bg-[#0F3D7A]/[0.04] p-4 dark:bg-blue-950/20 ${
                sectionOpen ? 'border-b border-slate-200 dark:border-slate-800' : ''
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <button
                  type="button"
                  disabled={Boolean(categoryFilter)}
                  onClick={() =>
                    setExpandedSections((prev) => ({
                      ...prev,
                      [cat.id]: !sectionOpen,
                    }))
                  }
                  className={`flex items-start gap-2 text-left ${
                    categoryFilter ? 'cursor-default' : 'cursor-pointer'
                  }`}
                >
                  {!categoryFilter && (
                    <span className="mt-0.5 rounded-lg p-0.5 text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800">
                      {sectionOpen ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </span>
                  )}
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {cat.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatPercent(cat.shareOfIncome)} of monthly income •{' '}
                      {cat.subsections.length}{' '}
                      {cat.subsections.length === 1 ? 'item' : 'items'}
                    </p>
                  </div>
                </button>

                {!isLocked && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditCatModal(cat);
                        setCatAllocInput(String(cat.allocatedAmount));
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit Budget
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddSubModal({
                          categoryId: cat.id,
                          parentId: null,
                          title: `Add Item to ${cat.name}`,
                        });
                        setNewSubName('');
                        setNewSubAlloc('0');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0F3D7A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E64C8]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Item
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Allocated
                  </div>
                  <div className="tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                    {formatCurrency(cat.allocatedAmount, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Actual
                  </div>
                  <div className="tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                    {cat.actualTotal === 0
                      ? '-'
                      : formatCurrency(cat.actualTotal, currency)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Difference
                  </div>
                  <span
                    className={`tabular-nums inline-block rounded-lg px-2.5 py-0.5 text-sm font-bold ${
                      overspent
                        ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                    }`}
                  >
                    {formatCurrency(diff, currency, { showPlusSign: true })}
                  </span>
                </div>
              </div>

              {Math.abs(cat.subsectionAllocationDelta) > 0.01 && (
                <p
                  className={`mt-2 text-xs font-medium ${
                    cat.subsectionAllocationDelta < 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {cat.subsectionAllocationDelta < 0
                    ? `Subsections total ${formatCurrency(
                        cat.subsectionAllocatedTotal,
                        currency
                      )} (${formatCurrency(
                        Math.abs(cat.subsectionAllocationDelta),
                        currency
                      )} over category budget).`
                    : `Unassigned within category: ${formatCurrency(
                        cat.subsectionAllocationDelta,
                        currency
                      )}`}
                </p>
              )}

              {sectionOpen &&
                cat.type === 'savings' &&
                shortfall.isShortfallActive && (
                  <ShortfallReasonBox
                    shortfall={shortfall}
                    currencyStyle={currency}
                    readOnly={isLocked}
                    onReasonChange={saveShortfallReason}
                  />
                )}
            </div>

            {/* Subsections List */}
            {sectionOpen &&
              (cat.subsections.length === 0 ? (
                <div className="p-4 text-sm text-slate-500">
                  No subsections yet.
                </div>
              ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {cat.subsections.map((node) =>
                  node.isParent ? (
                    <div key={node.item.id}>
                      {/* Parent Auto-Rollup Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 px-4 py-3 dark:bg-slate-800/30">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedParents((prev) => ({
                              ...prev,
                              [node.item.id]: !isParentExpanded(node.item.id),
                            }))
                          }
                          className="flex items-center gap-2 text-left"
                        >
                          {isParentExpanded(node.item.id) ? (
                            <ChevronDown className="h-4 w-4 text-slate-500" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-slate-500" />
                          )}
                          <div>
                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                              {node.item.name}
                            </span>
                            <span className="ml-2 text-xs text-slate-500">
                              ({node.children.length} sub-items • auto-rollup)
                            </span>
                            <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                              Alloc:{' '}
                              {formatCurrency(node.effectiveAllocated, currency)}{' '}
                              • Actual:{' '}
                              {node.effectiveActual === 0
                                ? '-'
                                : formatCurrency(node.effectiveActual, currency)}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-2">
                          <span
                            className={`tabular-nums rounded-lg px-2.5 py-1 text-xs font-bold ${
                              node.variance.isOverspent
                                ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                            }`}
                          >
                            {formatCurrency(node.variance.difference, currency, {
                              showPlusSign: true,
                            })}
                          </span>
                          {!isLocked && (
                            <>
                              <button
                                type="button"
                                title={`Add sub-item to ${node.item.name}`}
                                onClick={() => {
                                  setAddSubModal({
                                    categoryId: cat.id,
                                    parentId: node.item.id,
                                    title: `Add Sub-item under ${node.item.name}`,
                                  });
                                  setNewSubName('');
                                  setNewSubAlloc('0');
                                }}
                                className="rounded-lg p-1.5 text-[#0F3D7A] hover:bg-[#DBEAFE] dark:text-blue-300 dark:hover:bg-blue-950"
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Rename group"
                                onClick={() => {
                                  setRenameModal({
                                    id: node.item.id,
                                    name: node.item.name,
                                  });
                                  setRenameInput(node.item.name);
                                }}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Delete group"
                                onClick={() => deleteSubsection(node.item.id)}
                                className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {isParentExpanded(node.item.id) && (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {node.children.map((child) => (
                            <LeafSubsectionRow
                              key={child.item.id}
                              node={child}
                              currency={currency}
                              readOnly={isLocked}
                              indent
                              onUpdate={(patch) =>
                                updateSubsectionValues(child.item.id, patch)
                              }
                              onOpenEntries={() =>
                                setEntriesSubId(child.item.id)
                              }
                              onRename={() => {
                                setRenameModal({
                                  id: child.item.id,
                                  name: child.item.name,
                                });
                                setRenameInput(child.item.name);
                              }}
                              onDelete={() => deleteSubsection(child.item.id)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <LeafSubsectionRow
                      key={node.item.id}
                      node={node}
                      currency={currency}
                      readOnly={isLocked}
                      indent={false}
                      actualPresetOptions={
                        cat.type === 'savings' &&
                        node.item.name.trim().toLowerCase() ===
                          'monthly savings'
                          ? [5000, 10000, 15000]
                          : undefined
                      }
                      onUpdate={(patch) =>
                        updateSubsectionValues(node.item.id, patch)
                      }
                      onOpenEntries={() => setEntriesSubId(node.item.id)}
                      onAddChild={() => {
                        setAddSubModal({
                          categoryId: cat.id,
                          parentId: node.item.id,
                          title: `Add Nested Sub-item under ${node.item.name}`,
                        });
                        setNewSubName('');
                        setNewSubAlloc('0');
                      }}
                      onRename={() => {
                        setRenameModal({
                          id: node.item.id,
                          name: node.item.name,
                        });
                        setRenameInput(node.item.name);
                      }}
                      onDelete={() => deleteSubsection(node.item.id)}
                    />
                  )
                )}
              </div>
              ))}
          </section>
        );
      })}

      {/* Edit Category Allocation Modal */}
      <Modal
        open={editCatModal !== null}
        onClose={() => setEditCatModal(null)}
        title={`Edit ${editCatModal?.name ?? ''} Budget`}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!editCatModal) return;
            updateCategoryAllocation(
              editCatModal.id,
              parseNonNegativeNumber(catAllocInput)
            );
            setEditCatModal(null);
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Allocated Budget
            </label>
            <input
              type="text"
              inputMode="decimal"
              autoFocus
              value={catAllocInput}
              onChange={(e) => {
                const clean = sanitizeNonNegativeNumericInput(e.target.value);
                if (clean !== null) setCatAllocInput(clean);
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditCatModal(null)}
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

      {/* Add Subsection Modal */}
      <Modal
        open={addSubModal !== null}
        onClose={() => setAddSubModal(null)}
        title={addSubModal?.title ?? 'Add Item'}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!addSubModal || !newSubName.trim()) return;
            addSubsection({
              categoryId: addSubModal.categoryId,
              parentId: addSubModal.parentId,
              name: newSubName.trim(),
              allocatedAmount: parseNonNegativeNumber(newSubAlloc),
            });
            setAddSubModal(null);
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Item Name
            </label>
            <input
              type="text"
              autoFocus
              value={newSubName}
              onChange={(e) => setNewSubName(e.target.value)}
              placeholder="e.g., Internet, Gym, Haircut"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Allocated Budget
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={newSubAlloc}
              onChange={(e) => {
                const clean = sanitizeNonNegativeNumericInput(e.target.value);
                if (clean !== null) setNewSubAlloc(clean);
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddSubModal(null)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
            >
              Add Item
            </button>
          </div>
        </form>
      </Modal>

      {/* Rename Modal */}
      <Modal
        open={renameModal !== null}
        onClose={() => setRenameModal(null)}
        title="Rename Subsection"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!renameModal || !renameInput.trim()) return;
            renameSubsection(renameModal.id, renameInput.trim());
            setRenameModal(null);
          }}
        >
          <input
            type="text"
            autoFocus
            value={renameInput}
            onChange={(e) => setRenameInput(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRenameModal(null)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
            >
              Rename
            </button>
          </div>
        </form>
      </Modal>

      {/* Itemized Entries Modal */}
      <Modal
        open={entriesSub !== null}
        onClose={() => {
          setEntriesSubId(null);
          setEntryAmount('');
          setEntryNote('');
        }}
        title={`${entriesSub?.name ?? ''} — Expense Entries`}
        subtitle="Logged entries automatically sum into this subsection's Actual Amount."
      >
        {entriesSub && (
          <div className="space-y-4">
            {!isLocked && (
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const amt = parseNonNegativeNumber(entryAmount);
                  if (amt <= 0) return;
                  addSubsectionEntry(entriesSub.id, amt, entryNote);
                  setEntryAmount('');
                  setEntryNote('');
                }}
              >
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Amount"
                  value={entryAmount}
                  onChange={(e) => {
                    const clean = sanitizeNonNegativeNumericInput(e.target.value);
                    if (clean !== null) setEntryAmount(clean);
                  }}
                  className="w-28 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder="Note (optional)"
                  value={entryNote}
                  onChange={(e) => setEntryNote(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#0F3D7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E64C8]"
                >
                  Add
                </button>
              </form>
            )}

            {entriesSub.entries.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No itemized entries logged yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {entriesSub.entries.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div>
                      <div className="tabular-nums font-bold text-slate-900 dark:text-white">
                        {formatCurrency(entry.amount, currency)}
                      </div>
                      <div className="text-xs text-slate-500">
                        {entry.note || 'Expense'} •{' '}
                        {new Date(entry.entryDate).toLocaleString()}
                      </div>
                    </div>
                    {!isLocked && (
                      <button
                        type="button"
                        onClick={() =>
                          deleteSubsectionEntry(entriesSub.id, entry.id)
                        }
                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function LeafSubsectionRow({
  node,
  currency,
  readOnly,
  indent,
  actualPresetOptions,
  onUpdate,
  onOpenEntries,
  onAddChild,
  onRename,
  onDelete,
}: {
  node: SubsectionNode;
  currency: CurrencyFormatStyle;
  readOnly: boolean;
  indent: boolean;
  actualPresetOptions?: number[];
  onUpdate: (patch: { allocatedAmount?: number; actualAmount?: number }) => void;
  onOpenEntries: () => void;
  onAddChild?: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  const [allocStr, setAllocStr] = useState(String(node.item.allocatedAmount));
  const [actualStr, setActualStr] = useState(String(node.item.actualAmount));
  const [allocFocused, setAllocFocused] = useState(false);
  const [actualFocused, setActualFocused] = useState(false);

  const displayedAlloc = allocFocused
    ? allocStr
    : String(node.item.allocatedAmount);
  const displayedActual = actualFocused
    ? actualStr
    : node.item.actualAmount === 0
      ? '-'
      : String(node.item.actualAmount);

  const diff = node.variance.difference;
  const overspent = node.variance.isOverspent;

  return (
    <div
      className={`py-3 pr-4 ${
        indent ? 'pl-9' : 'pl-4'
      } transition hover:bg-slate-50/50 dark:hover:bg-slate-800/20`}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {indent && (
            <CornerDownRight className="h-3.5 w-3.5 text-slate-400" />
          )}
          <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {node.item.name}
          </span>
          {node.item.isFoodLinked && (
            <Link
              href="/meals"
              className="inline-flex items-center gap-1 rounded-full bg-[#DBEAFE] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F3D7A] hover:bg-blue-200 dark:bg-blue-950/70 dark:text-blue-200"
            >
              <Utensils className="h-3 w-3" />
              Meal Sync
            </Link>
          )}
          {node.item.entries.length > 0 && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {node.item.entries.length} logged
            </span>
          )}
        </div>

        {!readOnly && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              title="Itemized expense entries"
              onClick={onOpenEntries}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F3D7A] dark:hover:bg-slate-800"
            >
              <Receipt className="h-4 w-4" />
            </button>
            {!indent && onAddChild && (
              <button
                type="button"
                title="Add nested sub-item"
                onClick={onAddChild}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F3D7A] dark:hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              title="Rename"
              onClick={onRename}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Delete"
              onClick={onDelete}
              className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Three-Value Row Structure: Allocated | Actual | Difference */}
      <div className="grid grid-cols-3 gap-2.5">
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Allocated
          </span>
          <input
            type="text"
            inputMode="decimal"
            disabled={readOnly}
            value={displayedAlloc}
            onFocus={() => {
              setAllocFocused(true);
              setAllocStr(String(node.item.allocatedAmount));
            }}
            onBlur={() => setAllocFocused(false)}
            onChange={(e) => {
              const clean = sanitizeNonNegativeNumericInput(e.target.value);
              if (clean === null) return;
              setAllocStr(clean);
              onUpdate({ allocatedAmount: parseNonNegativeNumber(clean) });
            }}
            className="tabular-nums w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-medium text-slate-900 focus:border-[#0F3D7A] focus:bg-white focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Actual
          </span>
          {actualPresetOptions ? (
            <select
              disabled={readOnly}
              value={node.item.actualAmount === 0 ? '' : String(node.item.actualAmount)}
              onChange={(e) => {
                const raw = e.target.value;
                onUpdate({ actualAmount: raw === '' ? 0 : Number(raw) });
              }}
              className="tabular-nums w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-medium text-slate-900 focus:border-[#0F3D7A] focus:bg-white focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">-</option>
              {actualPresetOptions.map((amt) => (
                <option key={amt} value={String(amt)}>
                  {formatCurrency(amt, currency)}
                </option>
              ))}
              {node.item.actualAmount > 0 &&
                !actualPresetOptions.includes(node.item.actualAmount) && (
                  <option value={String(node.item.actualAmount)}>
                    {formatCurrency(node.item.actualAmount, currency)}
                  </option>
                )}
            </select>
          ) : (
            <input
              type="text"
              inputMode="decimal"
              disabled={readOnly}
              placeholder="-"
              value={displayedActual}
              onFocus={() => {
                setActualFocused(true);
                setActualStr(
                  node.item.actualAmount === 0
                    ? ''
                    : String(node.item.actualAmount)
                );
              }}
              onBlur={() => setActualFocused(false)}
              onChange={(e) => {
                const clean = sanitizeNonNegativeNumericInput(e.target.value);
                if (clean === null) return;
                setActualStr(clean);
                onUpdate({ actualAmount: parseNonNegativeNumber(clean) });
              }}
              className="tabular-nums w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-medium text-slate-900 focus:border-[#0F3D7A] focus:bg-white focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          )}
        </label>

        <div className="flex flex-col justify-end">
          <div
            className={`rounded-xl px-2.5 py-1.5 text-right ${
              overspent
                ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
            }`}
          >
            <div className="text-[10px] font-semibold uppercase opacity-80">
              Difference
            </div>
            <div className="tabular-nums truncate text-sm font-bold">
              {formatCurrency(diff, currency, { showPlusSign: true })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
