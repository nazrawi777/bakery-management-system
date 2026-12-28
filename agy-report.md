# Bakery Batch 2 Report (`agy-report.md`)

**Branch:** `bakery-batch2` (created from `bakery-step1-roles`)
**Environment:** Node `v22.23.5` (requested: `26.13.1` — not installed on this VM), pnpm `11.7.0`
**Note:** This file is intentionally uncommitted.

## Status Summary

| Item | Description | Status | Commit | Pushed |
|---|---|---|---|---|
| Setup | Branch `bakery-batch2`, specs read | DONE | - | - |
| ITEM 0 | Fix full sync path and retry (`manager_approval_requests` + all entity types) | DONE | `f63b309` | YES |
| ITEM 1 | Remove Spanish, keep Amharic and English, fallback to Amharic | DONE | `fcfc5a2` | YES |
| ITEM 2 | Feature 25 — Unit conversion | IN PROGRESS | - | - |
| ITEM 3 | Feature 3 — Products and prices | PENDING | - | - |
| ITEM 4 | Feature 8 — Stock per site | PENDING | - | - |
| ITEM 5 | Feature 24 — Opening stock and cash | PENDING | - | - |

## What Is Done
- Created branch `bakery-batch2` from `bakery-step1-roles`.
- Read `spec/batch1.md` (sections 3, 8), `spec/batch2.md` (sections 24, 25), `spec/batch4.md`, `spec/TRACKER.csv`, `docs/BAKERY-DECISIONS.md`.
- **ITEM 0 (Sync fix) — `f63b309` (pushed):**
  - Added all 41 SQLite-backed missing entity types to `syncEntityConfig` (leaving only reserved no-table names `stock_adjustments` and `customer_catalogs`).
  - Extended `findEntity` for `fiscal_document_items`, `transfer_order_items`, `pharmacy_product_profiles` (PK `product_id`), and `pharmacy_recall_lots` (composite PK `recall_id:lot_id`).
  - Exported shared sync helpers from `@puntovivo/server` and updated `apps/desktop/src/main/server-host/desktop-sync.ts` to reuse them inside an `IMMEDIATE` transaction and mark rows `status: 'synced'` instead of deleting them.
  - Fixed `apps/web/src/hooks/useOfflineSync.ts` so desktop `triggerSync` does not overwrite `lastSync` with `new Date()` when sync fails, and updates `pendingItems`/`conflicts` from the response.
  - Added 2 tests in `sync-contract-manifest.test.ts` verifying every queued `entityType` across `packages/server/src` has a `syncEntityConfig` handler and every non-reserved `SYNC_ENTITY_TYPES` entry is covered.
  - **What sync actually does:** Local SQLite outbox bookkeeping loop (no remote peer/server replication wired yet).
- **ITEM 1 (Remove Spanish) — `fcfc5a2` (pushed):**
  - Deleted all 92 files under `apps/web/src/i18n/locales/es/`.
  - Removed `'es'` from `resolveLocale.ts`, `i18n/index.ts`, `LanguageSelector.tsx`, `common.json`, `localeSettings.json`, and `i18nTestResources.ts`.
  - Any stored `'es'`/`'es-*'` user preference or tenant language falls back to Amharic (`'am'`), including in `packages/server/src/trpc/routers/users.ts` (`getMyLanguagePreference`). Electron main locale falls back to `'en'` (no Spanish sent).
  - Country, currency, and tax settings were untouched.
  - Updated `locale-parity.test.ts` to compare `en` and `am` and assert no `locales/es/*.json` files exist. (Note: `am` currently has 8 of 92 namespaces translated; the other 84 fall back to English via i18next.)
  - **Follow-up noted:** 4 unrelated test files still have static imports of deleted `locales/es/*.json`: `translateServerError.test.ts`, `shell-bootstrap.test.tsx`, `Header.test.tsx`, `OfflineCapabilityGrid.audit.test.ts`.

## Files Changed
- ITEM 0 (`f63b309`): `packages/server/src/trpc/routers/sync/helpers.ts`, `packages/server/src/index.ts`, `packages/server/src/__tests__/sync-contract-manifest.test.ts`, `apps/desktop/src/main/server-host/desktop-sync.ts`, `apps/web/src/hooks/useOfflineSync.ts`.
- ITEM 1 (`fcfc5a2`): deleted `apps/web/src/i18n/locales/es/*` (92 files); updated `resolveLocale.ts`, `i18n/index.ts`, `en/common.json`, `en/localeSettings.json`, `locale-parity.test.ts`, `resolveLocale.test.ts`, `LanguageSelector.tsx`, `LanguageSelector.test.tsx`, `i18nTestResources.ts`, `packages/server/src/trpc/routers/users.ts`.

## Commands & Results
- ITEM 0: `sync-contract-manifest.test.ts` 13/13 passed; `sync.test.ts` 51/51 passed; server build OK; desktop typecheck OK.
- ITEM 1: `resolveLocale.test.ts` 16/16 passed; `locale-parity.test.ts` 204/204 passed; `LanguageSelector.test.tsx` 5/5 passed.

## Doing Now
- ITEM 2: Feature 25 — Unit conversion (bag, kg, g, litre, ml, piece; package size per item and supplier; base unit decimal-safe; reject kg-to-litre without approved density; changing bag size must not alter old records).

## Left To Do
- ITEM 0: Fix sync path, add handler coverage test, report what sync actually does.
- ITEM 1: Remove Spanish locale and update parity tests.
- ITEM 2: Feature 25 unit conversion.
- ITEM 3: Feature 3 products and prices.
- ITEM 4: Feature 8 stock per site.
- ITEM 5: Feature 24 opening stock and cash.
- Final hand-test list and full report pasted in chat.

## Questions For Owner
(Will be added as items are implemented)
