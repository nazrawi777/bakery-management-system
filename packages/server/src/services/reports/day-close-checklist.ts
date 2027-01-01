/**
 * Per-register and per-draft rows behind the guided day close. The signed
 * report keeps only totals; these rows are what the manager acts on.
 */
import { and, asc, eq, gte, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';

import type { DatabaseInstance } from '../../db/index.js';
import {
  cashMovements,
  cashSessions,
  dayCloseSessionReviews,
  salePayments,
  saleReturns,
  sales,
  sites,
  users,
} from '../../db/schema.js';
import { roundMoney, sumMoneySql } from '../../lib/money.js';
import { isCarriedOverSql } from '../../application/sales/carryDraftOver.js';
import type { DayCloseChecklistOutput } from '../../trpc/schemas/reports.js';
import { DAY_CLOSE_BALANCED_EPSILON } from './day-close.js';
import { DAY_CLOSE_TIME_ZONE, resolveUtcDayWindow } from './day-window.js';

/** Retail drafts parked before the day ended; restaurant checks stay with their table. */
export function parkedRetailDraftConditions(tenantId: string, endExclusiveIso: string) {
  return and(
    eq(sales.tenantId, tenantId),
    eq(sales.status, 'draft'),
    isNotNull(sales.suspendedAt),
    isNull(sales.tableId),
    lt(sales.suspendedAt, endExclusiveIso)
  );
}

/** Sessions the report counts as closed that day. */
export function closedInWindowConditions(
  tenantId: string,
  startIso: string,
  endExclusiveIso: string
) {
  return and(
    eq(cashSessions.tenantId, tenantId),
    eq(cashSessions.status, 'closed'),
    gte(cashSessions.closedAt, startIso),
    lt(cashSessions.closedAt, endExclusiveIso)
  );
}

/** Started before the day ended and either never closed or closed after it. */
export function openAtDayEndConditions(tenantId: string, endExclusiveIso: string) {
  return and(
    eq(cashSessions.tenantId, tenantId),
    lt(cashSessions.openedAt, endExclusiveIso),
    sql`(${cashSessions.closedAt} is null or ${cashSessions.closedAt} >= ${endExclusiveIso})`
  );
}

/** Left for tomorrow by a decision made on or after the day's start; each close decides again. */
export function carriedForDaySql(startIso: string) {
  return sql<boolean>`(${isCarriedOverSql()} AND ${sales.carriedOverAt} >= ${startIso})`;
}

export function hasCashDifference(overShort: number | null): boolean {
  return overShort !== null && Math.abs(overShort) > DAY_CLOSE_BALANCED_EPSILON;
}

export function isUnexplainedDifference(row: {
  overShort: number | null;
  differenceReason: string | null;
}): boolean {
  return hasCashDifference(row.overShort) && row.differenceReason === null;
}

export async function computeDayCloseChecklist(
  db: DatabaseInstance,
  input: { tenantId: string; date: string }
): Promise<DayCloseChecklistOutput> {
  const { startIso, endExclusiveIso } = resolveUtcDayWindow(input.date, DAY_CLOSE_TIME_ZONE);

  const sessionRows = db
    .select({
      id: cashSessions.id,
      siteId: cashSessions.siteId,
      siteName: sites.name,
      status: cashSessions.status,
      registerName: cashSessions.registerName,
      cashierName: users.name,
      openedAt: cashSessions.openedAt,
      closedAt: cashSessions.closedAt,
      actualCount: cashSessions.actualCount,
      actualCountDenominations: cashSessions.actualCountDenominations,
      firstCloseCount: cashSessions.firstCloseCount,
      firstCloseCountDenominations: cashSessions.firstCloseCountDenominations,
      openingFloat: cashSessions.openingFloat,
      expectedBalance: cashSessions.expectedBalance,
      overShort: cashSessions.overShort,
      differenceReason: cashSessions.differenceReason,
      differenceNote: cashSessions.differenceNote,
    })
    .from(cashSessions)
    .innerJoin(users, eq(users.id, cashSessions.cashierId))
    .innerJoin(sites, and(eq(sites.id, cashSessions.siteId), eq(sites.tenantId, input.tenantId)))
    .where(
      or(
        closedInWindowConditions(input.tenantId, startIso, endExclusiveIso),
        openAtDayEndConditions(input.tenantId, endExclusiveIso)
      )
    )
    .orderBy(asc(cashSessions.openedAt))
    .all();

  const sessionIds = sessionRows.map(row => row.id);
  const occurredAt = sql<string>`coalesce(${sales.checkoutCompletedAt}, ${sales.createdAt})`;
  const salesRows = sessionIds.length
    ? db
        .select({
          sessionId: sales.cashSessionId,
          count: sql<number>`count(*)`,
          discounts: sumMoneySql(sales.discountAmount),
        })
        .from(sales)
        .where(
          and(
            eq(sales.tenantId, input.tenantId),
            inArray(sales.cashSessionId, sessionIds),
            inArray(sales.status, ['completed', 'voided']),
            gte(occurredAt, startIso),
            lt(occurredAt, endExclusiveIso)
          )
        )
        .groupBy(sales.cashSessionId)
        .all()
    : [];
  const paymentRows = sessionIds.length
    ? db
        .select({
          sessionId: sales.cashSessionId,
          method: salePayments.method,
          amount: sumMoneySql(salePayments.amount),
        })
        .from(salePayments)
        .innerJoin(sales, eq(sales.id, salePayments.saleId))
        .where(
          and(
            eq(salePayments.tenantId, input.tenantId),
            inArray(sales.cashSessionId, sessionIds),
            inArray(sales.status, ['completed', 'voided']),
            gte(occurredAt, startIso),
            lt(occurredAt, endExclusiveIso)
          )
        )
        .groupBy(sales.cashSessionId, salePayments.method)
        .all()
    : [];
  const returnRows = sessionIds.length
    ? db
        .select({ sessionId: sales.cashSessionId, amount: sumMoneySql(saleReturns.refundAmount) })
        .from(saleReturns)
        .innerJoin(sales, eq(sales.id, saleReturns.saleId))
        .where(
          and(
            eq(saleReturns.tenantId, input.tenantId),
            inArray(sales.cashSessionId, sessionIds),
            gte(saleReturns.createdAt, startIso),
            lt(saleReturns.createdAt, endExclusiveIso)
          )
        )
        .groupBy(sales.cashSessionId)
        .all()
    : [];
  const movementRows = sessionIds.length
    ? db
        .select({
          sessionId: cashMovements.sessionId,
          type: cashMovements.type,
          amount: sumMoneySql(cashMovements.amount),
        })
        .from(cashMovements)
        .where(
          and(
            eq(cashMovements.tenantId, input.tenantId),
            inArray(cashMovements.sessionId, sessionIds),
            lt(cashMovements.createdAt, endExclusiveIso)
          )
        )
        .groupBy(cashMovements.sessionId, cashMovements.type)
        .all()
    : [];
  const dayMovementRows = sessionIds.length
    ? db
        .select({
          sessionId: cashMovements.sessionId,
          type: cashMovements.type,
          amount: sumMoneySql(cashMovements.amount),
        })
        .from(cashMovements)
        .where(
          and(
            eq(cashMovements.tenantId, input.tenantId),
            inArray(cashMovements.sessionId, sessionIds),
            gte(cashMovements.createdAt, startIso),
            lt(cashMovements.createdAt, endExclusiveIso)
          )
        )
        .groupBy(cashMovements.sessionId, cashMovements.type)
        .all()
    : [];
  const reviews = sessionIds.length
    ? db
        .select({
          id: dayCloseSessionReviews.id,
          sessionId: dayCloseSessionReviews.sessionId,
          review: dayCloseSessionReviews.review,
          note: dayCloseSessionReviews.note,
          reviewedBy: users.name,
          reviewedAt: dayCloseSessionReviews.reviewedAt,
        })
        .from(dayCloseSessionReviews)
        .innerJoin(users, eq(users.id, dayCloseSessionReviews.reviewedByUserId))
        .where(
          and(
            eq(dayCloseSessionReviews.tenantId, input.tenantId),
            inArray(dayCloseSessionReviews.sessionId, sessionIds)
          )
        )
        .orderBy(asc(dayCloseSessionReviews.reviewedAt))
        .all()
    : [];
  const salesBySession = new Map(salesRows.map(row => [row.sessionId, row]));
  const paymentBySession = new Map<string, { cash: number; card: number; transfer: number }>();
  for (const payment of paymentRows) {
    if (!payment.sessionId) continue;
    const totals = paymentBySession.get(payment.sessionId) ?? { cash: 0, card: 0, transfer: 0 };
    if (payment.method === 'cash') totals.cash = payment.amount;
    if (payment.method === 'card') totals.card = payment.amount;
    if (payment.method === 'transfer') totals.transfer = payment.amount;
    paymentBySession.set(payment.sessionId, totals);
  }
  const returnsBySession = new Map(returnRows.map(row => [row.sessionId, row.amount]));
  const movementsBySession = new Map<string, { total: number; added: number; taken: number }>();
  for (const movement of movementRows) {
    const totals = movementsBySession.get(movement.sessionId) ?? { total: 0, added: 0, taken: 0 };
    totals.total += movement.amount;
    movementsBySession.set(movement.sessionId, totals);
  }
  const dayMovementsBySession = new Map<string, { added: number; taken: number }>();
  for (const movement of dayMovementRows) {
    const totals = dayMovementsBySession.get(movement.sessionId) ?? { added: 0, taken: 0 };
    if (movement.type === 'paid_in' || movement.type === 'replenishment')
      totals.added += movement.amount;
    if (movement.type === 'paid_out' || movement.type === 'skim')
      totals.taken += Math.abs(movement.amount);
    dayMovementsBySession.set(movement.sessionId, totals);
  }
  const reviewsBySession = new Map<string, typeof reviews>();
  for (const review of reviews) {
    reviewsBySession.set(review.sessionId, [
      ...(reviewsBySession.get(review.sessionId) ?? []),
      review,
    ]);
  }

  const draftRows = db
    .select({
      id: sales.id,
      saleNumber: sales.saleNumber,
      label: sales.suspendedLabel,
      total: sales.total,
      suspendedAt: sales.suspendedAt,
      carriedOver: carriedForDaySql(startIso),
    })
    .from(sales)
    .where(parkedRetailDraftConditions(input.tenantId, endExclusiveIso))
    .orderBy(asc(sales.suspendedAt))
    .all();

  return {
    date: input.date,
    sessions: sessionRows.map(row => {
      const closedInWindow =
        row.status === 'closed' && row.closedAt !== null && row.closedAt < endExclusiveIso;
      return {
        id: row.id,
        siteId: row.siteId,
        siteName: row.siteName,
        registerName: row.registerName,
        cashierName: row.cashierName,
        status: closedInWindow ? 'closed' : 'open',
        openedAt: row.openedAt,
        closedAt: closedInWindow ? row.closedAt : null,
        counted: closedInWindow && row.actualCount !== null,
        openingFloat: row.openingFloat,
        cashSales: paymentBySession.get(row.id)?.cash ?? 0,
        cashAdded: dayMovementsBySession.get(row.id)?.added ?? 0,
        cashTakenOut: dayMovementsBySession.get(row.id)?.taken ?? 0,
        expectedBalance: closedInWindow
          ? row.expectedBalance
          : roundMoney(row.openingFloat + (movementsBySession.get(row.id)?.total ?? 0)),
        firstCount: closedInWindow ? row.firstCloseCount : null,
        actualCount: closedInWindow ? row.actualCount : null,
        firstCountDenominations: closedInWindow ? row.firstCloseCountDenominations : null,
        actualCountDenominations: closedInWindow ? row.actualCountDenominations : null,
        cardTotal: paymentBySession.get(row.id)?.card ?? 0,
        transferTotal: paymentBySession.get(row.id)?.transfer ?? 0,
        salesCount: salesBySession.get(row.id)?.count ?? 0,
        returnTotal: returnsBySession.get(row.id) ?? 0,
        discounts: salesBySession.get(row.id)?.discounts ?? 0,
        overShort: closedInWindow ? row.overShort : null,
        hasDifference: closedInWindow && hasCashDifference(row.overShort),
        differenceReason: closedInWindow ? row.differenceReason : null,
        differenceNote: closedInWindow ? row.differenceNote : null,
        reviews: (reviewsBySession.get(row.id) ?? []).map(review => ({
          id: review.id,
          review: review.review,
          note: review.note,
          reviewedBy: review.reviewedBy,
          reviewedAt: review.reviewedAt,
        })),
      };
    }),
    drafts: draftRows.map(row => ({
      id: row.id,
      saleNumber: row.saleNumber,
      label: row.label,
      total: row.total,
      suspendedAt: row.suspendedAt!,
      carriedOver: Boolean(row.carriedOver),
    })),
  };
}
