# Clinic Services Modal Select All Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a tri-state "Select all (N)" checkbox pill to `ClinicServicesModal` that toggles `isAvailable` for all currently visible (`filteredRows`) services.

**Architecture:** Extend `ClinicServicesModal` in place with derived visibility counts (`visibleOfferedCount`, `allVisibleOffered`, `someVisibleOffered`), a `selectAllRef` synced via `useEffect` for the native `indeterminate` DOM property, a `handleToggleAllVisible` handler that updates only IDs in `filteredRows`, and a matching checkbox pill next to `Offered only`.

**Tech Stack:** React 19, TypeScript 5.7, Tailwind CSS 4, Vite 6.

**Spec:** [2026-12-30-clinic-services-select-all-design.md](file:///home/antigravity/nickob4by/Angela/docs/superpowers/specs/2026-12-30-clinic-services-select-all-design.md)

## Global Constraints

- Strictly scoped to `apps/web/src/components/admin/ClinicServicesModal.tsx`; no backend, API, pricing, or `serviceIsActive` changes.
- Use a native `<input type="checkbox">` nested inside a `<label>`, syncing the DOM `indeterminate` property via a ref and `useEffect`.
- Match existing pill styling (`rounded-full border border-[#e2d9ef] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#4f475b]`) and `accent-[#6b3fa0]`; preserve native keyboard focus outlines (no `outline-none`).
- Never clear existing draft `priceInput`, `priceMaxInput`, `depositInput`, `unitInput`, `remarksInput`, or `bookableEffective` values when toggling `isAvailable`.
- Leave rows outside `filteredRows` untouched.
- No new dependencies.

## Review Focus

- **Filtered category or search active:** toggling Select all modifies only `filteredRows`; switching back to `All` shows previously hidden rows unchanged.
- **Partial selection (indeterminate state):** when some (not all) visible rows have `isAvailable === true`, `selectAllRef.current.indeterminate` is `true`, and clicking Select all checks every visible row instead of unchecking them.
- **Empty filtered results or loading/saving:** `filteredRows.length === 0`, `loading`, or `saving` disables the checkbox with lowered opacity and `cursor-not-allowed`, and clears `indeterminate` (`false`).
- **Draft fields preserved across toggle-off / toggle-on:** unchecking all visible rows and re-checking them retains any edited price/deposit/unit/remarks/bookable values.
- **`Offered only` interaction & `Hidden globally` rows:** unchecking all while `Offered only` is active empties `filteredRows` cleanly and leaves the control disabled; visible `Hidden globally` rows are toggled just like their per-row checkbox.

---

### Task 1: Add tri-state Select All control to `ClinicServicesModal`

**Files:**
- Modify: `apps/web/src/components/admin/ClinicServicesModal.tsx` (lines 1, 30, 102, 106, 200-209)

**Interfaces:**
- Consumes: `rows`, `filteredRows`, `loading`, `saving`, `setRows` inside `ClinicServicesModal`.
- Produces:
  - `selectAllRef: React.RefObject<HTMLInputElement | null>`
  - `visibleOfferedCount: number`
  - `allVisibleOffered: boolean`
  - `someVisibleOffered: boolean`
  - `selectAllDisabled: boolean`
  - `handleToggleAllVisible(): void`

- [ ] **Step 1: Add `useRef` import and `selectAllRef`**

  In `apps/web/src/components/admin/ClinicServicesModal.tsx`, import `useRef` from `'react'` on line 1, and declare `const selectAllRef = useRef<HTMLInputElement>(null);` alongside the existing modal state/refs (below line 30).

- [ ] **Step 2: Derive visibility selection state and sync `indeterminate`**

  Immediately after `filteredRows` (`useMemo`, line 102), add:
  - `visibleOfferedCount`: `useMemo` counting `r.isAvailable` within `filteredRows`.
  - `allVisibleOffered`: `filteredRows.length > 0 && visibleOfferedCount === filteredRows.length`.
  - `someVisibleOffered`: `visibleOfferedCount > 0 && visibleOfferedCount < filteredRows.length`.
  - `selectAllDisabled`: `loading || saving || filteredRows.length === 0`.
  - `useEffect` setting `if (selectAllRef.current) selectAllRef.current.indeterminate = someVisibleOffered;` with dependency `[someVisibleOffered]`.

- [ ] **Step 3: Implement `handleToggleAllVisible()`**

  Immediately after `updateRow` (line 106), implement `handleToggleAllVisible()`:
  - Return early if `filteredRows.length === 0`.
  - Compute `const nextAvailable = !allVisibleOffered;` and `const visibleIds = new Set(filteredRows.map((r) => r.serviceId));`.
  - Call `setRows((prev) => prev.map((r) => (visibleIds.has(r.serviceId) ? { ...r, isAvailable: nextAvailable } : r)));` so non-visible rows and all draft fields remain unchanged.

- [ ] **Step 4: Render the `Select all (N)` pill beside `Offered only`**

  In the filter bar (`div.flex.flex-wrap.items-center.gap-2`, lines 189–209), place the new `<label>` directly before the `Offered only` `<label>`:
  - Classes: `inline-flex items-center gap-1.5 rounded-full border border-[#e2d9ef] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#4f475b]` plus `selectAllDisabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'`.
  - `<input ref={selectAllRef} type="checkbox" checked={allVisibleOffered} disabled={selectAllDisabled} onChange={handleToggleAllVisible} className="h-3.5 w-3.5 accent-[#6b3fa0] disabled:cursor-not-allowed" />`
  - Label text: `Select all ({filteredRows.length})`

- [ ] **Step 5: Verify TypeScript and production build**

  Run: `npm --prefix apps/web run build`
  Expected: exits with code `0` (`tsc --noEmit` and `vite build` succeed with no errors).

- [ ] **Step 6: Verify behavior against the Review Focus checklist**

  Note: `apps/web/package.json` has no automated test script configured. Inspect the diff (`git diff apps/web/src/components/admin/ClinicServicesModal.tsx`) and verify each Review Focus item by tracing state transitions (and verify live in the browser if a local API/dev environment is available).

- [ ] **Step 7: Commit design, plan, and implementation**

  ```bash
  git add docs/superpowers/specs/2026-12-30-clinic-services-select-all-design.md docs/superpowers/plans/2026-12-30-clinic-services-select-all.md apps/web/src/components/admin/ClinicServicesModal.tsx
  git commit -m "feat: add select all toggle to clinic services modal"
  ```
