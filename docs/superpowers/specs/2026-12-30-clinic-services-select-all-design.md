# Clinic Services Modal: Select All Design

**Date:** 2026-12-30
**Component:** [ClinicServicesModal.tsx](file:///home/antigravity/nickob4by/Angela/apps/web/src/components/admin/ClinicServicesModal.tsx)
**Size:** Small change

## Intent & Why

Admins configuring a clinic's offerings in the Services & Pricing modal currently have to check or uncheck up to 55 services one by one. Adding a "Select all" toggle lets them bulk-mark or bulk-clear the currently visible services in one click.

## Goals, Non-Goals, Anti-Goals

- **Goals:**
  - Toggle `isAvailable` ("Offered") for all currently visible (`filteredRows`) services with a single click.
  - Reflect three states visually: none offered (unchecked), some offered (indeterminate dash), all offered (checked).
  - Keep rows outside the current filter untouched.
- **Non-Goals:**
  - Changing backend APIs, pricing defaults, or global `serviceIsActive` rules.
  - Bulk-editing prices, deposits, units, remarks, or the `Bookable` flag.
- **Anti-Goals:**
  - Silently toggling hidden/filtered-out rows when a category or search filter is active.
  - Wiping any existing draft price/deposit/unit/remarks inputs when toggling `Offered` off and back on.

## Constraints

- Follow existing modal visual conventions in `ClinicServicesModal.tsx` (pill border, `accent-[#6b3fa0]` native checkbox, pinned header filter bar).
- Use a native `<input type="checkbox">` nested inside a `<label>`, syncing the DOM `indeterminate` property via a ref and `useEffect`.
- Keep changes minimal and strictly scoped to `ClinicServicesModal.tsx`.

## Approaches Considered

1. **Scoped to currently visible (`filteredRows`) services (selected):** Enables bulk-toggling one category or search result at a time, and still toggles all 55 rows when `All` is selected with no search query. Tradeoff: selecting all 55 while filtered requires switching back to `All` first.
2. **Always toggle all 55 services regardless of filter:** Simpler scope rule, but makes it harder to bulk-offer a single category and risks accidentally modifying rows not currently visible.

## Design Decisions

- **Placement & label (my call):** Place a checkbox pill labeled `Select all (N)` in the header filter row right next to `Offered only` (where `N` is `filteredRows.length`), matching the pill styling of `Offered only`.
  ```text
  [ Search services...                ] [ ☐ Select all (55) ] [ ☐ Offered only ]
  ```
- **Selection state (my call):** Compute `visibleOfferedCount` over `filteredRows`:
  - `allVisibleOffered`: `filteredRows.length > 0 && visibleOfferedCount === filteredRows.length`
  - `someVisibleOffered`: `visibleOfferedCount > 0 && visibleOfferedCount < filteredRows.length`
  - Sync `selectAllRef.current.indeterminate = someVisibleOffered` in a `useEffect`.
- **Click behavior:** Build a `Set` of `serviceId` values from `filteredRows`. Set `isAvailable` to `!allVisibleOffered` for rows in that set; leave all other rows and all draft fields unchanged.
  - When `allVisibleOffered` is `true`, clicking unchecks all visible rows.
  - When unchecked or indeterminate, clicking checks all visible rows.
- **Edge cases (my call):**
  - Disable the control when `loading || saving || filteredRows.length === 0` with lowered opacity and `cursor-not-allowed`.
  - Include `Hidden globally` rows when they appear in `filteredRows` (consistent with the per-row `Offered` checkbox).
  - With `Offered only` enabled, unchecking all visible rows clears them from `filteredRows` as expected under the active filter.
  - Use a minimum accessible pill styling matching the header bar and preserve native keyboard focus outlines (no `outline-none`).

## Left to the Builder

- Exact helper naming (`handleToggleAllVisible`, `selectAllRef`) and Tailwind class formatting to match surrounding JSX in `ClinicServicesModal.tsx`.
- Manual verification via `npm run build` in `apps/web` (no unit test suite is configured in `apps/web/package.json`).
