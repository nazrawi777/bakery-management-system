import { useState } from 'react';
import { Clock3 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useToast } from '@/components/feedback/ToastProvider';
import { onErrorToast } from '@/lib/mutationHelpers';
import { trpc } from '@/lib/trpc';

export function CompanyTimeClockSettingsCard() {
  const { t } = useTranslation(['settings', 'errors']);
  const toast = useToast();
  const utils = trpc.useUtils();
  const query = trpc.timeClockSettings.get.useQuery();
  const persisted = query.data?.requireTimeClock;
  const [draft, setDraft] = useState(false);
  const [lastPersisted, setLastPersisted] = useState<boolean | undefined>();
  if (persisted !== undefined && persisted !== lastPersisted) {
    setLastPersisted(persisted);
    setDraft(persisted);
  }

  const update = trpc.timeClockSettings.update.useMutation({
    onSuccess: () => toast.success({ title: t('settings:company.timeClock.saved') }),
    onError: onErrorToast(toast, t, { titleKey: 'settings:company.timeClock.saveError' }),
    onSettled: () => utils.timeClockSettings.get.invalidate(),
  });
  const disabled = query.isLoading || update.isPending;
  const dirty = persisted !== undefined && persisted !== draft;

  return (
    <section className="rounded-2xl border border-line bg-surface p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
          <Clock3 className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="pv-title text-lg">{t('settings:company.timeClock.title')}</h2>
          <p className="mt-1 text-sm text-fg3">{t('settings:company.timeClock.description')}</p>
        </div>
      </div>
      <label className="mt-5 flex items-start gap-3 rounded-xl border border-line bg-surface-2 p-3 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 rounded border-secondary-300"
          checked={draft}
          disabled={disabled}
          onChange={event => setDraft(event.target.checked)}
        />
        <span>
          <span className="block font-medium text-secondary-900">
            {t('settings:company.timeClock.require')}
          </span>
          <span className="mt-0.5 block text-xs leading-5 text-fg4">
            {t('settings:company.timeClock.requireHelp')}
          </span>
        </span>
      </label>
      <button
        type="button"
        className="btn-primary mt-4"
        disabled={disabled || !dirty}
        onClick={() => update.mutate({ requireTimeClock: draft })}
      >
        {t('settings:company.timeClock.save')}
      </button>
    </section>
  );
}
