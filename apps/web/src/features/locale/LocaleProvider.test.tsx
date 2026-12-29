import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { persistLanguagePreference } from '@/i18n/resolveLocale';
import { getActiveTenantLocale, setActiveTenantLocale } from '@/lib/utils';
import {
  LocaleSync,
  useResolvedLocale,
  __localeStoreForTests,
  type ResolvedLocale,
} from './LocaleProvider';

let mockIsAuthenticated = false;
let mockTenant: { id: string } | null = null;
let mockLocale: ResolvedLocale | undefined;

vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({
    isAuthenticated: mockIsAuthenticated,
  }),
}));

vi.mock('@/features/tenant/TenantProvider', () => ({
  useTenant: () => ({
    currentTenant: mockTenant,
  }),
}));

vi.mock('@/lib/trpc', () => ({
  trpc: {
    tenantLocale: {
      get: {
        useQuery: (_input: unknown, options: { enabled?: boolean }) => ({
          data: options.enabled ? mockLocale : undefined,
          isLoading: false,
        }),
      },
    },
  },
}));

const colombiaLocale: ResolvedLocale = {
  locale: 'es-CO',
  language: 'am',
  countryCode: 'CO',
  currency: 'COP',
  currencySymbol: '$',
  legalDecimals: 2,
  displayDecimals: 0,
  timezone: 'America/Bogota',
  firstDayOfWeek: 1,
  dateFormatShort: 'dd/MM/yyyy',
  localeOverride: null,
  currencyOverride: null,
  timezoneOverride: null,
  firstDayOfWeekOverride: null,
  uiLocaleReady: true,
  isFallback: false,
};

function LocaleProbe() {
  const resolved = useResolvedLocale();
  return <span>{resolved.locale}</span>;
}

describe('LocaleSync ( store-backed locale)', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    mockIsAuthenticated = false;
    mockTenant = null;
    mockLocale = undefined;
    setActiveTenantLocale(null);
    __localeStoreForTests.getState().reset();
    await i18n.changeLanguage('am');
  });

  it('does not push the fallback language into i18n while unauthenticated', async () => {
    setActiveTenantLocale({
      locale: 'en-US',
      currency: 'USD',
      displayDecimals: 2,
      timezone: 'America/New_York',
      dateFormatShort: 'MM/dd/yyyy',
    });

    render(
      <>
        <LocaleSync />
        <LocaleProbe />
      </>
    );

    // Store falls back to en-US while unauthenticated.
    expect(screen.getByText('en-US')).toBeInTheDocument();
    await waitFor(() => {
      expect(getActiveTenantLocale()).toBeNull();
    });
    expect(i18n.resolvedLanguage ?? i18n.language).toBe('am');
  });

  it('uses the Amharic default when the authenticated user has no saved language', async () => {
    mockIsAuthenticated = true;
    mockTenant = { id: 'tenant-1' };
    mockLocale = colombiaLocale;
    await i18n.changeLanguage('en');

    render(
      <>
        <LocaleSync />
        <LocaleProbe />
      </>
    );

    expect(screen.getByText('es-CO')).toBeInTheDocument();
    await waitFor(() => {
      expect(getActiveTenantLocale()).toMatchObject({
        locale: 'es-CO',
        currency: 'COP',
        timezone: 'America/Bogota',
        dateFormatShort: 'dd/MM/yyyy',
      });
    });
    await waitFor(() => expect(i18n.resolvedLanguage ?? i18n.language).toBe('am'));
  });

  it('resets the resolved locale to the fallback on logout', async () => {
    // First, authenticate and load Colombia.
    mockIsAuthenticated = true;
    mockTenant = { id: 'tenant-1' };
    mockLocale = colombiaLocale;
    const { rerender } = render(
      <>
        <LocaleSync />
        <LocaleProbe />
      </>
    );
    await waitFor(() => {
      expect(screen.getByText('es-CO')).toBeInTheDocument();
    });

    // Then drop the session and re-render: the unauth branch resets the
    // singleton + store so no stale cashier locale leaks.
    mockIsAuthenticated = false;
    mockTenant = null;
    mockLocale = undefined;
    rerender(
      <>
        <LocaleSync />
        <LocaleProbe />
      </>
    );
    await waitFor(() => {
      expect(screen.getByText('en-US')).toBeInTheDocument();
    });
    expect(getActiveTenantLocale()).toBeNull();
  });

  it('caches the tenant language so the next boot paints it on the first frame', async () => {
    window.localStorage.removeItem('puntovivo-tenant-language');
    mockIsAuthenticated = true;
    mockTenant = { id: 'tenant-1' };
    mockLocale = colombiaLocale;

    render(
      <>
        <LocaleSync />
        <LocaleProbe />
      </>
    );

    await waitFor(() => {
      expect(window.localStorage.getItem('puntovivo-tenant-language')).toBe('am');
    });
  });

  it('keeps a saved English choice when the tenant resolves to Amharic', async () => {
    mockIsAuthenticated = true;
    mockTenant = { id: 'tenant-1' };
    mockLocale = colombiaLocale;
    persistLanguagePreference('en');

    render(
      <>
        <LocaleSync />
        <LocaleProbe />
      </>
    );

    await waitFor(() => expect(i18n.resolvedLanguage ?? i18n.language).toBe('en'));
    expect(window.localStorage.getItem('puntovivo-language-preference')).toBe('en');
  });

  it('keeps the cached tenant language across logout', async () => {
    window.localStorage.setItem('puntovivo-tenant-language', 'am');
    mockIsAuthenticated = false;
    mockTenant = null;
    mockLocale = undefined;

    render(
      <>
        <LocaleSync />
        <LocaleProbe />
      </>
    );

    await waitFor(() => {
      expect(screen.getByText('en-US')).toBeInTheDocument();
    });
    // The next operator on this terminal is overwhelmingly the same shop:
    // dropping the cache here would restore the boot-language jump.
    expect(window.localStorage.getItem('puntovivo-tenant-language')).toBe('am');
  });
});
