# Bakery Decisions

## Two-Site Transfers (Batch 4)

For zero-price factory-to-shop transfers, the transfer record's cost is retained in its valuation snapshots: `transfer_order_items.shipped_inventory_value_cents`, `shipped_cogs_value_cents`, `received_inventory_value_cents`, and `received_cogs_value_cents`. Transfer lot records also retain the unit-cost values used by inventory valuation. These remain cost/valuation data; the transfer sale price stays zero. No transfer behavior was changed for Batch 1.

Transfers between two shops (e.g. Main bakery dispatching to Shop A, or Shop A transferring to Shop B) legitimately reference two distinct `siteId` values (`fromSiteId` and `toSiteId`):
- **Dispatch (`transfers.create`)**: The caller must have an active, non-expired assignment to `fromSiteId` (enforced via `ensureUserSiteAccess`). `toSiteId` must be a valid active site in the same tenant (`ensureTenantSite`), even if the dispatcher is not assigned to the destination shop.
- **Receive (`transfers.receive`)**: In Batch 4 (Feature 5), receiving an `in_transit` transfer should verify that the receiving operator has an active, non-expired assignment to the transfer's `toSiteId` (destination shop), while `void` should require assignment to `fromSiteId` (or admin/owner).
- **List/Detail (`transfers.list`, `transfers.getById`)**: In Batch 4, filter results so non-admin operators only see transfers where `fromSiteId` or `toSiteId` is in their assigned sites.

---

## Shop lock gaps

The following procedures accept a `siteId` (or equivalent) in their input payload rather than relying solely on `ctx.siteId` from the `x-site-id` header. Procedures marked **Enforced** now call `ensureUserSiteAccess`; remaining procedures currently call `ensureTenantSite` (tenant-level check only) and are tracked here for follow-up hardening:

| File | Procedure(s) | Input field | Status / Risk |
|---|---|---|---|
| `packages/server/src/trpc/routers/inventory/queries.ts` | `listCountSessions`, `listEntries`, `listMovements`, `listReplenishmentSuggestions`, `listBalancesBySite`, `listCountableProducts` | `siteId` | **Enforced** (`ensureUserSiteAccess`) |
| `packages/server/src/trpc/routers/inventoryTransformations.ts` | `listRecipes`, `list` | `siteId` | **Enforced** (`ensureUserSiteAccess`) |
| `packages/server/src/trpc/routers/reports/profit.ts` | `margin` | `siteId` | **Enforced** (`ensureUserSiteAccess`) |
| `packages/server/src/trpc/routers/reports/accounting.ts` | `vouchers` | `siteId` | **Enforced** (`ensureUserSiteAccess`) |
| `packages/server/src/trpc/routers/transfers.ts` | `create` | `fromSiteId`, `toSiteId` | **Enforced** on `fromSiteId`; `toSiteId` checked via `ensureTenantSite` |
| `packages/server/src/trpc/routers/transfers.ts` | `receive`, `void`, `list`, `getById` | `transferId` (resolved to `fromSiteId`/`toSiteId`) | **Gap (Medium)** — `receive`/`void`/`getById` do not yet verify assignment to `toSiteId`/`fromSiteId`; tracked for Batch 4 Feature 5 |
| `packages/server/src/trpc/routers/inventoryLots.ts` | `list`, `getById`, lot mutations | `siteId` | **Gap (Medium)** — tenant-checked only; non-admin manager could query/adjust lots at another shop |
| `packages/server/src/trpc/routers/payments.ts` | `list`, `summary`, `depositMetrics` | `siteId` | **Gap (Medium)** — tenant-checked only; manager could view payment summaries for another shop |
| `packages/server/src/trpc/routers/providerPayables.ts` | `listInvoices`, `summary` | `siteId` | **Gap (Low/Medium)** — tenant-checked only |
| `packages/server/src/trpc/routers/products/queries.ts` | `list`, `search` | `siteId` | **Gap (Low)** — catalog read scoped to tenant; optional `siteId` for price/stock display |
| `packages/server/src/trpc/routers/quotations.ts` | `list`, `create`, `update` | `siteId` | **Gap (Low)** — tenant-checked only |
| `packages/server/src/trpc/routers/deliveryOrders.ts` | `list`, `create`, `updateStatus` | `siteId` | **Gap (Medium)** — tenant-checked only; tracked for Feature 42 |
| `packages/server/src/trpc/routers/externalOrders.ts` | `quote`, `list`, `accept`, `reject` | `siteId` | **Gap (Low)** — external order channel |
| `packages/server/src/trpc/routers/productSerials.ts` | `list`, `register` | `siteId` | **Gap (Low)** — serialized inventory (not used for bakery bread) |
| `packages/server/src/trpc/routers/registerIncidents.ts` | `list`, `create` | `siteId` | **Gap (Low)** — tenant-checked only |
| `packages/server/src/trpc/routers/lossPrevention.ts` | `getSettings`, `updateSettings` | `siteId` | **Gap (Low)** — admin/manager setting |
| `packages/server/src/trpc/routers/managerApprovals.ts` | `list`, `decide` | `siteId` | **Gap (Medium)** — manager could view/approve requests from another shop |
| `packages/server/src/trpc/routers/authority.ts` | `list`, `grant` | `siteId` | **Gap (Low)** — admin/manager authority |
| `packages/server/src/trpc/routers/auth/mutations.ts` | `pairDevice` | `siteId` | **Gap (Low)** — device pairing (`adminProcedure` / pairing token) |
| `packages/server/src/trpc/routers/sites.ts` | `update`, `delete`, `listLocationAssignments` | `siteId` | **Admin-only** (`adminProcedure`) |
| `packages/server/src/trpc/routers/transferDestinations.ts` | `list`, `save` | `siteId` | **Gap (Low)** — tenant-checked only |
| `packages/server/src/trpc/routers/sequentials.ts` | `list`, `create`, `update` | `siteId` | **Gap (Low)** — admin/manager numbering config |
| `packages/server/src/trpc/routers/quickKeys.ts` | `list`, `save` | `siteId` | **Gap (Low)** — POS quick-key layout |
| `packages/server/src/trpc/routers/setupReadiness.ts` | `check`, `summary` | `siteId` | **Gap (Low)** — setup readiness read |
| `packages/server/src/trpc/routers/peripherals/queries.ts`, `crud.ts`, `actions.ts` | `list`, `upsert`, `testPrint` | `siteId` | **Gap (Low)** — hardware peripheral config |
| `packages/server/src/trpc/routers/kds.ts`, `kdsConfiguration.ts` | `listStations`, `saveStation`, `listRoutes` | `siteId` | **Gap (Low)** — KDS (not used in bakery shops) |
| `packages/server/src/trpc/routers/restaurantTables.ts`, `restaurantModifiers.ts`, `reservations.ts` | table/modifier/reservation procedures | `siteId` | **Gap (Low)** — restaurant vertical only |
| `packages/server/src/trpc/routers/employeeAttendance.ts`, `employeeSchedules.ts`, `employeeShifts.ts`, `schedulePlans.ts`, `timeOff.ts`, `workforce.ts` | workforce scheduling/attendance | `siteId` | **Gap (Low)** — HR/workforce scheduling |
| `packages/server/src/trpc/routers/fiscalNumbering.ts` | `list`, `create` | `siteId` | **Out of scope** — fiscal module (untouched per project rule) |
| `packages/server/src/trpc/routers/payroll.ts` | `list`, `run`, `profiles` | `siteId` | **Out of scope** — payroll module (untouched per project rule) |
| `packages/server/src/trpc/routers/pharmacy.ts` | pharmacy procedures | `siteId` | **Out of scope** — pharmacy module (untouched per project rule) |

## Known debt and follow-ups (feature 1)

- factory_staff views use `as unknown as` casts in inventory/queries.ts, inventoryTransformations.ts and sites.ts. Replace with dedicated factory_staff procedures in batch 3 (production).
- Transfers between two sites check user assignment only at the origin site. Revisit in batch 4 (dispatch).
