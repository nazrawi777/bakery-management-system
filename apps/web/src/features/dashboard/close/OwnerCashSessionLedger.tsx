import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import type { CloseSession } from './closeModel';

type ReviewKind = 'counting_mistake' | 'missing_money' | 'other';

type LedgerSession = CloseSession & {
  siteName: string;
  openedAt: string;
  cashSales: number;
  cashAdded: number;
  cashTakenOut: number;
  expectedBalance: number;
  firstCount: number | null;
  actualCount: number | null;
  firstCountDenominations: { value: number; count: number }[] | null;
  actualCountDenominations: { value: number; count: number }[] | null;
  cardTotal: number;
  transferTotal: number;
  salesCount: number;
  returnTotal: number;
  discounts: number;
  reviews: {
    id: string;
    review: ReviewKind;
    note: string;
    reviewedBy: string;
    reviewedAt: string;
  }[];
};

export function OwnerCashSessionLedger({
  sessions,
  isOwner,
  busy,
  formatCurrency,
  formatTime,
  onReview,
}: {
  sessions: LedgerSession[];
  isOwner: boolean;
  busy: boolean;
  formatCurrency: (amount: number) => string;
  formatTime: (iso: string) => string;
  onReview: (sessionId: string, review: ReviewKind, note: string) => void;
}) {
  const { t } = useTranslation('dayCloseGuide');
  return (
    <section
      className="mt-5 space-y-3"
      aria-labelledby="owner-cash-ledger-title"
      data-testid="owner-cash-ledger"
    >
      <h2 id="owner-cash-ledger-title" className="text-lg font-semibold text-fg1">
        {t('ledger.title')}
      </h2>
      {sessions.map(session => (
        <LedgerSessionRow
          key={session.id}
          session={session}
          isOwner={isOwner}
          busy={busy}
          formatCurrency={formatCurrency}
          formatTime={formatTime}
          onReview={onReview}
        />
      ))}
      {sessions.length === 0 && <p className="text-sm text-fg3">{t('ledger.empty')}</p>}
    </section>
  );
}

function LedgerSessionRow({
  session,
  isOwner,
  busy,
  formatCurrency,
  formatTime,
  onReview,
}: {
  session: LedgerSession;
  isOwner: boolean;
  busy: boolean;
  formatCurrency: (amount: number) => string;
  formatTime: (iso: string) => string;
  onReview: (sessionId: string, review: ReviewKind, note: string) => void;
}) {
  const { t } = useTranslation('dayCloseGuide');
  const [review, setReview] = useState<ReviewKind>('counting_mistake');
  const [note, setNote] = useState('');
  const denominationText = (items: LedgerSession['firstCountDenominations']) =>
    items?.map(item => `${formatCurrency(item.value)} × ${item.count}`).join(', ') ??
    t('ledger.notCounted');

  return (
    <article
      className="rounded-xl border border-line bg-surface-2 p-4"
      data-testid={`ledger-session-${session.id}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-fg1">
            {session.siteName} · {session.registerName}
          </h3>
          <p className="text-sm text-fg3">
            {session.cashierName} · {t(`ledger.status.${session.status}`)}
          </p>
        </div>
        <p className="text-xs text-fg3">
          {t('ledger.opened', { time: formatTime(session.openedAt) })}
          {session.closedAt
            ? ` · ${t('ledger.closed', { time: formatTime(session.closedAt) })}`
            : ''}
        </p>
      </header>
      <dl className="mt-3 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <LedgerValue label={t('ledger.openingCash')} value={formatCurrency(session.openingFloat)} />
        <LedgerValue label={t('ledger.cashSales')} value={formatCurrency(session.cashSales)} />
        <LedgerValue label={t('ledger.cashAdded')} value={formatCurrency(session.cashAdded)} />
        <LedgerValue
          label={t('ledger.cashTakenOut')}
          value={formatCurrency(session.cashTakenOut)}
        />
        <LedgerValue label={t('ledger.expected')} value={formatCurrency(session.expectedBalance)} />
        <LedgerValue
          label={t('ledger.firstCount')}
          value={
            session.firstCount === null
              ? t('ledger.notCounted')
              : formatCurrency(session.firstCount)
          }
        />
        <LedgerValue
          label={t('ledger.firstDenominations')}
          value={denominationText(session.firstCountDenominations)}
        />
        <LedgerValue
          label={t('ledger.finalCount')}
          value={
            session.actualCount === null
              ? t('ledger.notCounted')
              : formatCurrency(session.actualCount)
          }
        />
        <LedgerValue
          label={t('ledger.finalDenominations')}
          value={denominationText(session.actualCountDenominations)}
        />
        <LedgerValue
          label={t('ledger.difference')}
          value={
            session.overShort === null ? t('ledger.notClosed') : formatCurrency(session.overShort)
          }
        />
        <LedgerValue
          label={t('ledger.reason')}
          value={
            session.differenceReason
              ? t(`difference.reasons.${session.differenceReason}`)
              : t('ledger.none')
          }
        />
        <LedgerValue label={t('ledger.card')} value={formatCurrency(session.cardTotal)} />
        <LedgerValue label={t('ledger.transfer')} value={formatCurrency(session.transferTotal)} />
        <LedgerValue label={t('ledger.salesCount')} value={String(session.salesCount)} />
        <LedgerValue label={t('ledger.returns')} value={formatCurrency(session.returnTotal)} />
        <LedgerValue label={t('ledger.discounts')} value={formatCurrency(session.discounts)} />
      </dl>
      {session.differenceNote && (
        <p className="mt-2 text-sm text-fg3">
          {t('ledger.reasonNote', { note: session.differenceNote })}
        </p>
      )}
      {session.reviews.map(item => (
        <p
          key={item.id}
          className="mt-2 rounded-lg bg-surface px-3 py-2 text-sm"
          data-testid="ledger-review-record"
        >
          {t(`ledger.reviewKinds.${item.review}`)} · {item.reviewedBy} ·{' '}
          {formatTime(item.reviewedAt)} — {item.note}
        </p>
      ))}
      {isOwner && session.status === 'closed' && (
        <form
          className="mt-4 grid gap-2 sm:grid-cols-[minmax(9rem,0.7fr)_minmax(14rem,1.5fr)_auto]"
          onSubmit={event => {
            event.preventDefault();
            if (note.trim().length < 3) return;
            onReview(session.id, review, note.trim());
            setNote('');
          }}
        >
          <label className="sr-only" htmlFor={`ledger-review-${session.id}`}>
            {t('ledger.reviewType')}
          </label>
          <select
            id={`ledger-review-${session.id}`}
            className="input"
            value={review}
            onChange={event => setReview(event.target.value as ReviewKind)}
          >
            <option value="counting_mistake">{t('ledger.reviewKinds.counting_mistake')}</option>
            <option value="missing_money">{t('ledger.reviewKinds.missing_money')}</option>
            <option value="other">{t('ledger.reviewKinds.other')}</option>
          </select>
          <label className="sr-only" htmlFor={`ledger-note-${session.id}`}>
            {t('ledger.reviewNote')}
          </label>
          <input
            id={`ledger-note-${session.id}`}
            data-testid={`ledger-note-${session.id}`}
            className="input"
            value={note}
            maxLength={240}
            onChange={event => setNote(event.target.value)}
            placeholder={t('ledger.reviewNote')}
          />
          <Button
            data-testid={`ledger-approve-${session.id}`}
            type="submit"
            disabled={busy || note.trim().length < 3}
          >
            {t('ledger.approveReview')}
          </Button>
        </form>
      )}
    </article>
  );
}

function LedgerValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-fg3">{label}</dt>
      <dd className="break-words font-medium text-fg1">{value}</dd>
    </div>
  );
}
