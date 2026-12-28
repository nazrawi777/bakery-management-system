import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { trpc } from '@/lib/trpc';

export function BusinessCalendarNotesCard(): React.ReactElement {
  const { t } = useTranslation('settings');
  const utils = trpc.useUtils();
  const notes = trpc.businessCalendarNotes.list.useQuery();
  const create = trpc.businessCalendarNotes.create.useMutation({
    onSuccess: () => utils.businessCalendarNotes.list.invalidate(),
  });
  const remove = trpc.businessCalendarNotes.delete.useMutation({
    onSuccess: () => utils.businessCalendarNotes.list.invalidate(),
  });
  const [kind, setKind] = useState<'holiday' | 'season'>('holiday');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');

  return (
    <section className="card space-y-4 p-6" data-testid="business-calendar-notes">
      <div>
        <h2 className="text-lg font-semibold text-secondary-950">{t('businessCalendar.title')}</h2>
        <p className="text-sm text-secondary-600">{t('businessCalendar.description')}</p>
      </div>
      <form
        className="grid gap-3 sm:grid-cols-[10rem_1fr_2fr_auto]"
        onSubmit={event => {
          event.preventDefault();
          create.mutate({ kind, title, note });
          setTitle('');
          setNote('');
        }}
      >
        <label className="space-y-1 text-sm">
          <span>{t('businessCalendar.kind')}</span>
          <select className="input w-full" value={kind} onChange={e => setKind(e.target.value as typeof kind)}>
            <option value="holiday">{t('businessCalendar.holiday')}</option>
            <option value="season">{t('businessCalendar.season')}</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span>{t('businessCalendar.name')}</span>
          <input className="input w-full" maxLength={160} required value={title} onChange={e => setTitle(e.target.value)} />
        </label>
        <label className="space-y-1 text-sm">
          <span>{t('businessCalendar.note')}</span>
          <input className="input w-full" maxLength={2000} value={note} onChange={e => setNote(e.target.value)} />
        </label>
        <button className="btn-primary self-end" disabled={create.isPending} type="submit">
          {t('businessCalendar.add')}
        </button>
      </form>
      {notes.isLoading ? <p>{t('common:loading')}</p> : null}
      <ul className="divide-y divide-line">
        {notes.data?.map(item => (
          <li className="flex items-start justify-between gap-4 py-3" key={item.id}>
            <div>
              <p className="font-medium">{item.title} <span className="text-xs text-secondary-500">({t(`businessCalendar.${item.kind}`)})</span></p>
              {item.note ? <p className="text-sm text-secondary-600">{item.note}</p> : null}
            </div>
            <button className="btn-secondary" onClick={() => remove.mutate({ id: item.id })} type="button">
              {t('businessCalendar.delete')}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
