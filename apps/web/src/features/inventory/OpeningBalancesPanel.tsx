import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuth } from '@/features/auth/AuthProvider';
import { useToast } from '@/components/feedback/ToastProvider';
import { Modal } from '@/components/form-controls/Modal';
import { trpc } from '@/lib/trpc';
import { parseCashAmount } from '@/lib/parseCashAmount';

type CountLineDraft = {
  productId: string;
  supplierId: string;
  quantity: string;
  unit: 'bag' | 'kg' | 'g' | 'litre' | 'ml' | 'piece';
};
type CorrectionTarget = {
  sessionId: string;
  kind: 'cash' | 'stock';
  productId?: string;
  currentAmount: number;
};

export function OpeningBalancesPanel() {
  const { t } = useTranslation(['settings', 'errors']);
  const { user } = useAuth();
  const toast = useToast();
  const utils = trpc.useUtils();
  const isOwner = user?.role === 'admin';
  const [businessDate, setBusinessDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [cash, setCash] = useState('0');
  const [cashError, setCashError] = useState<string | null>(null);
  const [lines, setLines] = useState<CountLineDraft[]>([]);
  const [correctionTarget, setCorrectionTarget] = useState<CorrectionTarget | null>(null);
  const [approvalConfirmation, setApprovalConfirmation] = useState<
    (typeof sessions)[number] | null
  >(null);
  const [correctionAmount, setCorrectionAmount] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const sessionsQuery = trpc.inventory.openings.list.useQuery({});
  const productsQuery = trpc.products.list.useQuery({ page: 1, perPage: 200 });
  const providersQuery = trpc.providers.list.useQuery(
    { page: 1, perPage: 200 },
    { enabled: user?.role !== 'factory_staff' }
  );
  const packagesQuery = trpc.units.listPackages.useQuery({ includeInactive: false });
  const sessions = sessionsQuery.data?.items ?? [];
  const activeSession = sessions.find(session => session.id === activeSessionId) ?? null;
  const activeProducts = useMemo(
    () => productsQuery.data?.items ?? [],
    [productsQuery.data?.items]
  );

  const refresh = async () => {
    await Promise.all([
      utils.inventory.openings.list.invalidate(),
      utils.inventory.listBalancesBySite.invalidate(),
      utils.inventory.listStock.invalidate(),
      utils.inventory.listMovements.invalidate(),
    ]);
  };
  const createPlanMutation = trpc.inventory.openings.createPlan.useMutation({
    onSuccess: async () => {
      await utils.inventory.openings.list.invalidate();
      toast.success({ title: t('openingBalances.planCreated') });
    },
    onError: () => toast.error({ title: t('openingBalances.error') }),
  });
  const saveErrorMessage = (message: string) => {
    const reason =
      message === 'No active package size is configured for this item and supplier'
        ? t('openingBalances.packageSizeMissing')
        : message ===
            'Select a supplier because this item has different active bag sizes by supplier'
          ? t('openingBalances.supplierRequired')
          : message;
    return t('openingBalances.saveError', { reason });
  };
  const saveMutation = trpc.inventory.openings.saveDraft.useMutation({
    onSuccess: async () => {
      await refresh();
      setActiveSessionId(null);
      toast.success({ title: t('openingBalances.saved') });
    },
    onError: error => toast.error({ title: saveErrorMessage(error.message) }),
  });
  const approveMutation = trpc.inventory.openings.approve.useMutation({
    onSuccess: async () => {
      await refresh();
      toast.success({ title: t('openingBalances.approved') });
    },
    onError: () => toast.error({ title: t('openingBalances.error') }),
  });
  const correctMutation = trpc.inventory.openings.correct.useMutation({
    onSuccess: async () => {
      await refresh();
      setCorrectionTarget(null);
      setCorrectionReason('');
      toast.success({ title: t('openingBalances.corrected') });
    },
    onError: () => toast.error({ title: t('openingBalances.error') }),
  });

  const openDraft = (session: (typeof sessions)[number]) => {
    setActiveSessionId(session.id);
    setCash(String(session.openingCashAmount));
    setLines(
      session.lines.map(line => ({
        productId: line.productId,
        supplierId: line.supplierId ?? '',
        quantity: String(line.enteredQuantity),
        unit: line.enteredUnit as CountLineDraft['unit'],
      }))
    );
  };
  const addLine = () =>
    setLines(current => [
      ...current,
      { productId: '', supplierId: '', quantity: '', unit: 'piece' },
    ]);
  const updateLine = (index: number, change: Partial<CountLineDraft>) =>
    setLines(current => current.map((line, at) => (at === index ? { ...line, ...change } : line)));
  const openCorrection = (target: CorrectionTarget) => {
    setCorrectionTarget(target);
    setCorrectionAmount(String(target.currentAmount));
    setCorrectionReason('');
  };
  const requestApproval = (session: (typeof sessions)[number]) => {
    if (session.lines.length === 0 || session.openingCashAmount === 0) {
      setApprovalConfirmation(session);
      return;
    }
    void approveMutation.mutateAsync({ sessionId: session.id });
  };

  return (
    <section className="space-y-4" aria-labelledby="opening-balances-title">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="opening-balances-title" className="text-lg font-semibold text-secondary-900">
            {t('openingBalances.title')}
          </h2>
          <p className="mt-1 text-sm text-secondary-600">{t('openingBalances.description')}</p>
        </div>
        {isOwner && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="pv-field">
              <span className="label">{t('openingBalances.businessDate')}</span>
              <input
                className="pv-input"
                type="date"
                value={businessDate}
                onChange={event => setBusinessDate(event.target.value)}
              />
            </label>
            <button
              className="btn-primary"
              type="button"
              disabled={!businessDate || createPlanMutation.isPending}
              onClick={() => void createPlanMutation.mutateAsync({ businessDate })}
            >
              {t('openingBalances.createPlan')}
            </button>
            <Link className="btn-secondary" to="/data-import">
              {t('openingBalances.customerCredit')}
            </Link>
            <Link className="btn-secondary" to="/provider-payables">
              {t('openingBalances.supplierDebt')}
            </Link>
          </div>
        )}
      </div>

      {sessionsQuery.isLoading ? (
        <div className="card p-4" role="status">
          {t('openingBalances.loading')}
        </div>
      ) : sessions.length === 0 ? (
        <div className="card p-4 text-sm text-secondary-600">{t('openingBalances.empty')}</div>
      ) : (
        sessions.map(session => (
          <article
            key={session.id}
            className="card p-4"
            aria-label={`${session.siteName} ${session.businessDate}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-secondary-900">
                  {session.siteName} · {session.businessDate}
                </h3>
                <p className="mt-1 text-sm text-secondary-600">
                  {session.status === 'approved'
                    ? t('openingBalances.approved')
                    : t('openingBalances.draft')}{' '}
                  · {t('openingBalances.cash')}: {session.openingCashAmount.toLocaleString()}
                </p>
                {isOwner && session.status === 'draft' && (
                  <p className="mt-1 text-sm font-medium text-warning-800">
                    {t('openingBalances.pendingApproval')}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                {session.status === 'draft' && (
                  <>
                    <button
                      className="btn-secondary"
                      type="button"
                      onClick={() => openDraft(session)}
                    >
                      {t('openingBalances.enterCount')}
                    </button>
                    {isOwner && (
                      <button
                        className="btn-primary"
                        type="button"
                        disabled={approveMutation.isPending}
                        onClick={() => requestApproval(session)}
                      >
                        {t('openingBalances.approve')}
                      </button>
                    )}
                  </>
                )}
                {session.status === 'approved' && isOwner && (
                  <button
                    className="btn-secondary"
                    type="button"
                    onClick={() =>
                      openCorrection({
                        sessionId: session.id,
                        kind: 'cash',
                        currentAmount: session.openingCashAmount,
                      })
                    }
                  >
                    {t('openingBalances.correctCash')}
                  </button>
                )}
              </div>
            </div>
            {session.lines.length > 0 && (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b text-secondary-600">
                      <th className="py-2">{t('openingBalances.item')}</th>
                      <th>{t('openingBalances.entered')}</th>
                      <th>{t('openingBalances.baseQuantity')}</th>
                      {isOwner && session.status === 'approved' && (
                        <th>{t('openingBalances.action')}</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {session.lines.map(line => (
                      <tr key={line.id} className="border-b border-secondary-100">
                        <td className="py-2">{line.productName}</td>
                        <td>
                          {line.enteredQuantity} {line.enteredUnit}
                        </td>
                        <td>
                          {line.baseQuantity} {line.baseUnit}
                        </td>
                        {isOwner && session.status === 'approved' && (
                          <td>
                            <button
                              className="btn-ghost text-primary-700"
                              type="button"
                              onClick={() =>
                                openCorrection({
                                  sessionId: session.id,
                                  kind: 'stock',
                                  productId: line.productId,
                                  currentAmount: line.baseQuantity,
                                })
                              }
                            >
                              {t('openingBalances.correct')}
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {session.corrections.length > 0 && (
              <ul className="mt-3 space-y-1 text-xs text-secondary-600">
                {session.corrections.map(correction => (
                  <li key={correction.id}>
                    {t('openingBalances.correctionHistory', {
                      type: correction.correctionType,
                      previous: correction.previousAmount,
                      corrected: correction.correctedAmount,
                      reason: correction.reason,
                    })}
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))
      )}

      {activeSession && (
        <Modal
          isOpen
          onClose={() => setActiveSessionId(null)}
          title={t('openingBalances.enterTitle', { site: activeSession.siteName })}
          size="xl"
          footer={
            <>
              <button
                className="btn-secondary"
                type="button"
                onClick={() => setActiveSessionId(null)}
              >
                {t('common:actions.cancel')}
              </button>
              <button
                className="btn-primary"
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => {
                  const parsedCash = parseCashAmount(cash);
                  if (!parsedCash.ok) {
                    setCashError(
                      parsedCash.reason === 'negative'
                        ? t('openingBalances.cashAmountNegative')
                        : parsedCash.reason === 'required'
                          ? t('openingBalances.cashAmountRequired')
                          : t('openingBalances.cashAmountInvalid')
                    );
                    return;
                  }
                  setCashError(null);
                  void saveMutation.mutateAsync({
                    sessionId: activeSession.id,
                    openingCashAmount: parsedCash.value,
                    lines: lines
                      .filter(line => line.productId && line.quantity !== '')
                      .map(line => ({
                        productId: line.productId,
                        supplierId: line.supplierId || null,
                        quantity: Number(line.quantity),
                        unit: line.unit,
                      })),
                  });
                }}
              >
                {t('openingBalances.saveDraft')}
              </button>
            </>
          }
        >
          <div className="space-y-4">
            <label className="pv-field max-w-sm">
              <span className="label">{t('openingBalances.cash')}</span>
              <input
                className="pv-input"
                type="text"
                inputMode="decimal"
                value={cash}
                aria-invalid={cashError !== null}
                onChange={event => {
                  setCash(event.target.value);
                  setCashError(null);
                }}
              />
              {cashError && (
                <span role="alert" className="text-sm text-danger-600">
                  {cashError}
                </span>
              )}
            </label>
            <div className="space-y-2">
              {lines.map((line, index) => (
                <div
                  key={`${index}-${line.productId}`}
                  className="grid gap-2 rounded-lg border border-secondary-200 p-3 md:grid-cols-4"
                >
                  <label className="pv-field">
                    <span className="label">{t('openingBalances.item')}</span>
                    <select
                      className="pv-input"
                      value={line.productId}
                      onChange={event => updateLine(index, { productId: event.target.value })}
                    >
                      <option value="">{t('openingBalances.chooseItem')}</option>
                      {activeProducts.map(product => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="pv-field">
                    <span className="label">{t('openingBalances.supplier')}</span>
                    <select
                      className="pv-input"
                      value={line.supplierId}
                      onChange={event => updateLine(index, { supplierId: event.target.value })}
                    >
                      <option value="">{t('openingBalances.anySupplier')}</option>
                      {[
                        ...new Set(
                          (packagesQuery.data?.items ?? [])
                            .filter(pkg => pkg.productId === line.productId && pkg.supplierId)
                            .map(pkg => pkg.supplierId!)
                        ),
                      ].map(supplierId => (
                        <option key={supplierId} value={supplierId}>
                          {providersQuery.data?.items.find(provider => provider.id === supplierId)
                            ?.name ?? supplierId}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="pv-field">
                    <span className="label">{t('openingBalances.quantity')}</span>
                    <input
                      className="pv-input"
                      type="number"
                      min="0"
                      step="any"
                      value={line.quantity}
                      onChange={event => updateLine(index, { quantity: event.target.value })}
                    />
                  </label>
                  <label className="pv-field">
                    <span className="label">{t('openingBalances.unit')}</span>
                    <select
                      className="pv-input"
                      value={line.unit}
                      onChange={event =>
                        updateLine(index, { unit: event.target.value as CountLineDraft['unit'] })
                      }
                    >
                      <option value="bag">{t('openingBalances.bag')}</option>
                      <option value="kg">kg</option>
                      <option value="g">g</option>
                      <option value="litre">litre</option>
                      <option value="ml">ml</option>
                      <option value="piece">piece</option>
                    </select>
                  </label>
                </div>
              ))}
              <button className="btn-secondary" type="button" onClick={addLine}>
                {t('openingBalances.addItem')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {correctionTarget && (
        <Modal
          isOpen
          onClose={() => setCorrectionTarget(null)}
          title={
            correctionTarget.kind === 'cash'
              ? t('openingBalances.correctCash')
              : t('openingBalances.correctStock')
          }
          size="md"
          footer={
            <>
              <button
                className="btn-secondary"
                type="button"
                onClick={() => setCorrectionTarget(null)}
              >
                {t('common:actions.cancel')}
              </button>
              <button
                className="btn-primary"
                type="button"
                disabled={!correctionReason.trim() || correctMutation.isPending}
                onClick={() => {
                  const session = sessions.find(item => item.id === correctionTarget.sessionId);
                  if (!session) return;
                  if (correctionTarget.kind === 'cash')
                    void correctMutation.mutateAsync({
                      sessionId: session.id,
                      correctionType: 'cash',
                      correctedAmount: Number(correctionAmount),
                      reason: correctionReason,
                    });
                  else if (correctionTarget.productId)
                    void correctMutation.mutateAsync({
                      sessionId: session.id,
                      correctionType: 'stock',
                      productId: correctionTarget.productId,
                      correctedAmount: Number(correctionAmount),
                      reason: correctionReason,
                    });
                }}
              >
                {t('openingBalances.saveCorrection')}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <label className="pv-field">
              <span className="label">{t('openingBalances.correctedAmount')}</span>
              <input
                className="pv-input"
                type="number"
                min="0"
                step="any"
                value={correctionAmount}
                onChange={event => setCorrectionAmount(event.target.value)}
              />
            </label>
            <label className="pv-field">
              <span className="label">{t('openingBalances.reason')}</span>
              <textarea
                className="pv-input min-h-24"
                value={correctionReason}
                onChange={event => setCorrectionReason(event.target.value)}
              />
            </label>
          </div>
        </Modal>
      )}

      {approvalConfirmation && (
        <Modal
          isOpen
          onClose={() => setApprovalConfirmation(null)}
          title={t('openingBalances.confirmRiskyApprovalTitle')}
          size="sm"
          footer={
            <>
              <button
                className="btn-secondary"
                type="button"
                onClick={() => setApprovalConfirmation(null)}
              >
                {t('common:actions.cancel')}
              </button>
              <button
                className="btn-primary"
                type="button"
                disabled={approveMutation.isPending}
                onClick={() => {
                  void approveMutation.mutateAsync({ sessionId: approvalConfirmation.id });
                  setApprovalConfirmation(null);
                }}
              >
                {t('openingBalances.confirmRiskyApproval')}
              </button>
            </>
          }
        >
          <p className="text-sm text-secondary-700">
            {t('openingBalances.confirmRiskyApprovalMessage', {
              site: approvalConfirmation.siteName,
              noItems: approvalConfirmation.lines.length === 0,
              zeroCash: approvalConfirmation.openingCashAmount === 0,
            })}
          </p>
        </Modal>
      )}
    </section>
  );
}
