/** Append-only owner review records for individual cash sessions. */

import { and, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import type { DatabaseInstance } from '../../db/index.js';
import { cashSessions, dayCloseSessionReviews, users } from '../../db/schema.js';
import { throwServerError } from '../../lib/errorCodes.js';
import {
  dayCloseSessionReviewOutput,
  type DayCloseSessionReviewInput,
  type DayCloseSessionReviewOutput,
} from '../../trpc/schemas/reports.js';

export async function recordDayCloseSessionReview(
  db: DatabaseInstance,
  input: DayCloseSessionReviewInput & { tenantId: string; actorId: string }
): Promise<DayCloseSessionReviewOutput> {
  const session = db
    .select({ id: cashSessions.id, status: cashSessions.status })
    .from(cashSessions)
    .where(and(eq(cashSessions.id, input.sessionId), eq(cashSessions.tenantId, input.tenantId)))
    .get();
  if (!session) {
    throwServerError({
      trpcCode: 'NOT_FOUND',
      errorCode: 'CASH_SESSION_NOT_FOUND',
      message: 'The cash session was not found for this tenant',
      details: { sessionId: input.sessionId },
    });
  }
  if (session.status !== 'closed') {
    throwServerError({
      trpcCode: 'BAD_REQUEST',
      errorCode: 'CASH_SESSION_NOT_CLOSED',
      message: 'An owner review requires a closed cash session',
      details: { sessionId: input.sessionId },
    });
  }

  const reviewedAt = new Date().toISOString();
  const id = nanoid();
  db.insert(dayCloseSessionReviews)
    .values({
      id,
      tenantId: input.tenantId,
      sessionId: input.sessionId,
      review: input.review,
      note: input.note,
      reviewedByUserId: input.actorId,
      reviewedAt,
    })
    .run();
  const result = db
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
      and(eq(dayCloseSessionReviews.id, id), eq(dayCloseSessionReviews.tenantId, input.tenantId))
    )
    .get();
  return dayCloseSessionReviewOutput.parse(result);
}
