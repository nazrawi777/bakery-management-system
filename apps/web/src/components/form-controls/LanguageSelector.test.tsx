import i18next from 'i18next';
import { fireEvent, render, screen } from '@/test/utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageSelector } from './LanguageSelector';

const languageMock = vi.hoisted(() => ({
  saved: null as 'am' | 'en' | 'es' | null,
  set: vi.fn(),
}));

vi.mock('@/lib/trpc', () => ({
  trpc: {
    users: {
      getMyLanguagePreference: { useQuery: () => ({ data: { language: languageMock.saved } }) },
      setMyLanguagePreference: { useMutation: () => ({ mutate: languageMock.set }) },
    },
  },
}));

describe('LanguageSelector', () => {
  beforeEach(async () => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
    window.localStorage.clear();
    languageMock.saved = null;
    languageMock.set.mockClear();
    await i18next.changeLanguage('en');
  });

  it.each([
    ['en', 'Language: አማርኛ', 'አማርኛ'],
    ['es', 'Idioma: አማርኛ', 'አማርኛ'],
  ])('names the compact selector by purpose and visible value in %s', async (locale, name, text) => {
    await i18next.changeLanguage(locale);
    render(<LanguageSelector compact />);
    expect(screen.getByRole('button', { name })).toHaveTextContent(text);
  });

  it('keeps the compact name in step with the selected language', async () => {
    render(<LanguageSelector compact />);
    fireEvent.click(screen.getByRole('button', { name: 'Language: አማርኛ' }));
    fireEvent.click(screen.getByRole('option', { name: 'Español' }));
    expect(await screen.findByRole('button', { name: 'Idioma: Español' })).toHaveTextContent(
      'Español'
    );
    expect(languageMock.set).toHaveBeenCalledWith({ language: 'es' });
  });

  it('names the labelled selector from its visible label', () => {
    render(<LanguageSelector />);
    expect(screen.getByRole('button', { name: 'Language' })).toHaveTextContent('አማርኛ');
  });

  it('loads a saved user preference from the server', async () => {
    languageMock.saved = 'en';
    render(<LanguageSelector compact />);
    expect(await screen.findByRole('button', { name: 'Language: English' })).toHaveTextContent(
      'English'
    );
  });
});
