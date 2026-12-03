# Personal Budget — Next.js Web Application

Cross-platform Personal Financial Management (PFM) web application converted from the Flutter PFM specification into **Next.js 15 (App Router, TypeScript, Tailwind CSS v4)** with a **Royal & Ocean Blue** theme and 100% offline-first browser persistence.

## Core Capabilities
- **Custom Budget Cycles (Day 1–31)** with automatic short-month & leap-year clamping, *Current vs. Next Cycle* application policy, and read-only historical archiving.
- **Income & 3-Category Allocation** (*Savings and Investments*, *Wants*, *Needs*) with supplementary income entries and allocation guardrails.
- **Live Subsection Variance Tracking** (`Difference = Allocated - Actual` on every keystroke), nested parent–child auto-rollups (*Fashion → Grooming, Shopping*; *Utilities → Soap, Toothpaste, Sticks*), non-negative input validation, and itemized expense logs.
- **Savings & Investment Shortfall Accountability**: Conditional multi-line "Reason for Shortfall" box that activates whenever `actual_savings < allocated_savings`, blocks cycle closure until justified, and resets automatically when target is met.
- **Mode-Wise Weekly Meal Planner**: Editable Mon–Sun × Breakfast/Lunch/Dinner templates (*Not Go Home*, *Go Home*, + custom modes), null-safe skipped slots (`—`), per-week overrides without mutating base templates, and live rollup into the **Food** subsection.
- **PDF/CSV Reports, JSON Backup/Restore, PIN Lock & Dark Mode**.

## Running Locally

```powershell
cd "E:\Budget App - Nextjs"
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Verification Commands

```powershell
npm run typecheck
npm test
npm run build
```
