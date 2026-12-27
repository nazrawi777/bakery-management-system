import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Select } from './Select';
import { trpc } from '@/lib/trpc';
import {
  persistLanguagePreference,
  readLanguagePreference,
  resolveBootLocale,
} from '@/i18n/resolveLocale';

/** Shares the workstation language choice before and after authentication. */
export function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation('common');
  const [preference, setPreference] = useState(readLanguagePreference);
  const savedPreference = trpc.users.getMyLanguagePreference.useQuery();
  const savePreference = trpc.users.setMyLanguagePreference.useMutation();
  const savedLanguage = savedPreference.data?.language;

  useEffect(() => {
    if (savedLanguage === undefined) return;
    const next = savedLanguage ?? 'am';
    setPreference(next);
    persistLanguagePreference(next);
    if ((i18n.resolvedLanguage ?? i18n.language) !== next) void i18n.changeLanguage(next);
  }, [i18n.changeLanguage, savedLanguage]);

  return (
    <Select
      name="language"
      {...(compact ? { 'aria-label': t('language.label') } : { label: t('language.label') })}
      options={[
        { value: 'system', label: t('language.options.system') },
        { value: 'am', label: 'አማርኛ' },
        { value: 'es', label: t('language.options.es') },
        { value: 'en', label: t('language.options.en') },
      ]}
      value={preference}
      onChange={value => {
        if (value !== 'system' && value !== 'am' && value !== 'es' && value !== 'en') return;
        persistLanguagePreference(value);
        setPreference(value);
        void i18n.changeLanguage(resolveBootLocale());
        savePreference.mutate({ language: value === 'system' ? null : value });
      }}
      placeholder={t('language.placeholder')}
      className={
        compact
          ? 'pv-control-select h-10 border-line/70 bg-surface-2/70 px-3 text-[12.5px]'
          : 'min-w-36'
      }
    />
  );
}
