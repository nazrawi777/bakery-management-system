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

  it('offers only System, Amharic, and English (no Spanish)', () => {
    render(<LanguageSelector compact />);
    fireEvent.click(screen.getByRole('button', { name: 'Language: አማርኛ' }));
    expect(screen.getByRole('option', { name: 'System' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'አማርኛ' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'English' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Español' })).not.toBeInTheDocument();
  });

  it('saves English when selected', async () => {
    render(<LanguageSelector compact />);
    fireEvent.click(screen.getByRole('button', { name: 'Language: አማርኛ' }));
    fireEvent.click(screen.getByRole('option', { name: 'English' }));
    expect(await screen.findByRole('button', { name: 'Language: English' })).toHaveTextContent(
      'English'
    );
    expect(languageMock.set).toHaveBeenCalledWith({ language: 'en' });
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

  it('falls back to Amharic when a user has legacy Spanish saved on the server', async () => {
    languageMock.saved = 'es';
    render(<LanguageSelector compact />);
    expect(await screen.findByRole('button', { name: 'Language: አማርኛ' })).toHaveTextContent(
      'አማርኛ'
    );
  });
});
