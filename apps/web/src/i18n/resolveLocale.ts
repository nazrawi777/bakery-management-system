export type LanguagePreference = 'system' | 'en' | 'am';
const LANGUAGE_STORAGE_KEY = 'puntovivo-language-preference';
/**
 * Last language the tenant resolved to on this device. Distinct from the
 * preference key above: that one holds what the USER pinned, this one
 * caches what the SERVER answered, and the user's choice always wins.
 */
const TENANT_LANGUAGE_STORAGE_KEY = 'puntovivo-tenant-language';
const DEFAULT_LANGUAGE = 'am';
export type SupportedAppLocale = 'en' | 'am';
type SupportedElectronLocale = 'en' | 'am';

/**
 * Resolves an explicit user preference, defaulting to Amharic when none is set.
 * i18next falls back to English for keys or namespaces missing in Amharic.
 */
export function resolveLocale(preference: LanguagePreference): string {
  if (preference !== 'system') return preference;

  return DEFAULT_LANGUAGE;
}

/**
 * Collapse any resolved locale tag into the supported app locale set (am | en).
 * Spanish values (es, es-*) fall back to Amharic.
 */
export function toSupportedAppLocale(locale: string | null | undefined): SupportedElectronLocale {
  if (typeof locale === 'string' && locale.toLowerCase().startsWith('en')) return 'en';
  return 'am';
}

function toSupportedTenantLocale(locale: string | null | undefined): SupportedAppLocale {
  if (typeof locale !== 'string') return 'am';
  const normalized = locale.toLowerCase();
  if (normalized.startsWith('en')) return 'en';
  // Amharic is the default and fallback for legacy Spanish ('es') values.
  return 'am';
}

function readStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;

  try {
    const storage = window.localStorage;
    if (!storage || typeof storage.getItem !== 'function') {
      return null;
    }
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function isLanguagePreference(value: unknown): value is LanguagePreference {
  return value === 'system' || value === 'en' || value === 'am';
}

export function readLanguagePreference(): LanguagePreference {
  const stored = readStorage(LANGUAGE_STORAGE_KEY);
  if (typeof stored === 'string' && stored.toLowerCase().startsWith('es')) return 'am';
  return isLanguagePreference(stored) ? stored : 'am';
}

/**
 * Language the tenant resolved to the last time this device completed a
 * session, or null when the device has never seen one.
 * Legacy Spanish ('es') values fall back to Amharic ('am').
 */
export function readTenantLanguage(): SupportedAppLocale | null {
  const stored = readStorage(TENANT_LANGUAGE_STORAGE_KEY);
  if (stored === 'en' || stored === 'am') return stored;
  if (typeof stored === 'string' && stored.toLowerCase().startsWith('es')) return 'am';
  return null;
}

/**
 * Remember the tenant language so the NEXT boot paints it on the first
 * frame. Without this cache a shop whose workstation runs an English OS
 * but whose tenant resolves to Amharic boots English, and the language
 * swap that lands with `tenantLocale.get` re-renders the whole tree and
 * reflows every string that wraps differently — a visible jump on every
 * single launch. Survives logout on purpose: the next operator on a POS
 * terminal is overwhelmingly the same shop, and a wrong guess costs one
 * corrected frame on the following boot instead of one on every boot.
 */
export function persistTenantLanguage(language: string | null | undefined): void {
  if (typeof window === 'undefined') return;

  try {
    const storage = window.localStorage;
    if (!storage || typeof storage.setItem !== 'function') {
      return;
    }
    storage.setItem(TENANT_LANGUAGE_STORAGE_KEY, toSupportedTenantLocale(language));
  } catch {
    // Ignore storage write failures (private mode, disabled storage, or test stubs).
  }
}

/**
 * Language the app must BOOT in, in precedence order: what the user
 * pinned, then the tenant language this device last saw, then the default
 * language (Amharic).
 */
export function resolveBootLocale(): string {
  const preference = readLanguagePreference();
  if (preference !== 'system') return preference;
  return readTenantLanguage() ?? resolveLocale('system');
}

export function persistLanguagePreference(preference: LanguagePreference): void {
  if (typeof window === 'undefined') return;

  try {
    const storage = window.localStorage;
    if (!storage || typeof storage.setItem !== 'function') {
      return;
    }

    storage.setItem(LANGUAGE_STORAGE_KEY, preference);
  } catch {
    // Ignore storage write failures (private mode, disabled storage, or test stubs).
  }
}
