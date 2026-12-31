# Handoff

Branch: `bakery-batch2` (`origin/bakery-batch2`)

## Items

| Item | Status | Files changed | Commands and results | Commit / pushed |
| --- | --- | --- | --- | --- |
| 0. Fix server router type errors | DONE | `packages/server/src/trpc/routers/lossPrevention.ts`; `packages/server/src/trpc/routers/timeClockSettings.ts`; `HANDOFF.md` | `pnpm --filter @puntovivo/server exec tsc --noEmit --pretty false --incremental --tsBuildInfoFile /tmp/bakery-server.tsbuildinfo` — passed. `pnpm --filter @puntovivo/server exec vitest run src/__tests__/time-clock-settings.test.ts src/__tests__/loss-prevention.test.ts` — passed, 2 files / 17 tests. | Pending |
| 7. Live site and tier price sync | PARTLY DONE | Existing implementation in `apps/web/src/features/sales/cartPriceSync.ts` and associated changes in commit `4cf17c12`; review and finish next. | No verification run yet for item 7. | `4cf17c12` is already on `origin/bakery-batch2`; next item changes pending. |
| 1. Cash amount input parsing | NOT DONE | — | — | — |
| 5. Owner low and negative stock views | NOT DONE | — | — | — |
| 6. Confirm empty/zero opening approval | NOT DONE | — | — | — |
| 2. Blind close and recount flow | NOT DONE | — | — | — |
| 3. Owner daily closing report and review | NOT DONE | — | — | — |

## Current state

- `git pull --ff-only origin bakery-batch2` — completed; already up to date.
- Item 0 fixes the nullable active-site argument and audit-log object typing. No `any` or `@ts-ignore` was added.
- Item 4 stock warning remains complete in commit `40529e80`, already pushed to `origin/bakery-batch2`.
- `codex.md` exists as an untracked prior-session work log. It is being preserved and must not be committed.
- No `.db`, `.local`, `.env`, or `codex.md` files may be committed.

## Exact next step

Review the existing item 7 code from commit `4cf17c12`, especially `apps/web/src/features/sales/cartPriceSync.ts`, the product live-price query, and checkout server price resolution. Finish and verify item 7 before moving to item 1. Ensure site price takes precedence over tier 1, the cashier sees old and new prices before an unpaid sale is charged, the server charges the current price, and existing sales retain their saved price.

## Questions

None.
