import { afterEach, describe, expect, it } from 'vitest';
import {
  persistLanguagePreference,
  persistTenantLanguage,
  readLanguagePreference,
  readTenantLanguage,
  resolveBootLocale,
  resolveLocale,
  toSupportedAppLocale,
} from './resolveLocale';

const originalNavigator = navigator;
const originalLocalStorage = window.localStorage;

afterEach(() => {
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: originalNavigator,
  });

  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  });

  originalLocalStorage.clear();
});

describe('resolveLocale', () => {
  it('returns the explicit preference when one is provided', () => {
    expect(resolveLocale('am')).toBe('am');
    expect(resolveLocale('en')).toBe('en');
  });

  it('defaults to Amharic for system preference regardless of browser locale', () => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        languages: ['es-CO', 'es'],
        language: 'en-US',
      },
    });

    expect(resolveLocale('system')).toBe('am');
  });

  it('defaults to Amharic when navigator provides no usable locale', () => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        languages: [''],
        language: '',
      },
    });

    expect(resolveLocale('system')).toBe('am');
  });
});

describe('toSupportedAppLocale', () => {
  it('falls back legacy Spanish and unknown locales to Amharic', () => {
    expect(toSupportedAppLocale('es-CO')).toBe('am');
    expect(toSupportedAppLocale('es_MX')).toBe('am');
    expect(toSupportedAppLocale('pt-BR')).toBe('am');
    expect(toSupportedAppLocale(undefined)).toBe('am');
  });

  it('maps English locales to en', () => {
    expect(toSupportedAppLocale('en-US')).toBe('en');
    expect(toSupportedAppLocale('en')).toBe('en');
  });
});

describe('language preference storage', () => {
  it('reads a valid persisted preference', () => {
    originalLocalStorage.setItem('puntovivo-language-preference', 'en');
    expect(readLanguagePreference()).toBe('en');
  });

  it('falls back legacy Spanish preference to Amharic', () => {
    originalLocalStorage.setItem('puntovivo-language-preference', 'es');
    expect(readLanguagePreference()).toBe('am');
  });

  it('uses the Amharic default when localStorage is not a real Storage implementation', () => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {},
    });

    expect(readLanguagePreference()).toBe('am');
  });

  it('ignores storage write attempts when setItem is unavailable', () => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {},
    });

    expect(() => persistLanguagePreference('en')).not.toThrow();
  });
});

describe('tenant language cache', () => {
  it('falls back legacy Spanish tenant locale to Amharic and preserves English', () => {
    persistTenantLanguage('es-CO');
    expect(readTenantLanguage()).toBe('am');

    persistTenantLanguage('en-US');
    expect(readTenantLanguage()).toBe('en');
  });

  it('reads raw legacy Spanish cache value as Amharic', () => {
    window.localStorage.setItem('puntovivo-tenant-language', 'es');
    expect(readTenantLanguage()).toBe('am');
  });

  it('returns null when the device has never completed a session', () => {
    expect(readTenantLanguage()).toBeNull();
  });

  it('ignores a corrupt cached value instead of booting into it', () => {
    window.localStorage.setItem('puntovivo-tenant-language', 'fr');
    expect(readTenantLanguage()).toBeNull();
  });
});

describe('resolveBootLocale', () => {
  function setNavigatorLanguage(language: string) {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { ...originalNavigator, language, languages: [language] },
    });
  }

  it('lets an explicit user preference beat the cached tenant language', () => {
    persistTenantLanguage('es');
    persistLanguagePreference('en');
    expect(resolveBootLocale()).toBe('en');
  });

  it('keeps the Amharic default when there is no saved user choice', () => {
    setNavigatorLanguage('en-US');
    persistTenantLanguage('es');
    expect(resolveBootLocale()).toBe('am');
  });

  it('defaults to Amharic on a device with no saved language or cached tenant', () => {
    setNavigatorLanguage('es-CO');
    expect(resolveBootLocale()).toBe('am');
  });
});
