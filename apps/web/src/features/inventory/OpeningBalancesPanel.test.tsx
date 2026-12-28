import { beforeAll, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { render } from '@/test/utils';

const { useAuthMock, createPlanMock, sessionsMock } = vi.hoisted(() => ({
  useAuthMock: vi.fn(),
  createPlanMock: vi.fn(),
  sessionsMock: { items: [] as Array<Record<string, unknown>> },
}));
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: useAuthMock }));
vi.mock('@/components/feedback/ToastProvider', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));
vi.mock('@/lib/trpc', () => {
  const mutation = (mutateAsync: ReturnType<typeof vi.fn> = vi.fn()) => ({
    mutateAsync,
    isPending: false,
  });
  const invalidate = vi.fn(async () => undefined);
  return {
    trpc: {
      useUtils: () => ({
        inventory: {
          openings: { list: { invalidate } },
          listBalancesBySite: { invalidate },
          listStock: { invalidate },
          listMovements: { invalidate },
        },
      }),
      inventory: {
        openings: {
          list: { useQuery: () => ({ data: sessionsMock, isLoading: false }) },
          createPlan: { useMutation: () => mutation(createPlanMock) },
          saveDraft: { useMutation: () => mutation() },
          approve: { useMutation: () => mutation() },
          correct: { useMutation: () => mutation() },
        },
      },
      products: { list: { useQuery: () => ({ data: { items: [] } }) } },
      providers: { list: { useQuery: () => ({ data: { items: [] } }) } },
      units: { listPackages: { useQuery: () => ({ data: { items: [] } }) } },
    },
  };
});

import { OpeningBalancesPanel } from './OpeningBalancesPanel';

describe('OpeningBalancesPanel', () => {
  beforeAll(async () => {
    await i18next.changeLanguage('en');
  });

  it('lets the owner set an opening date and prepare drafts for all locations', async () => {
    sessionsMock.items = [];
    useAuthMock.mockReturnValue({ user: { id: 'owner-1', role: 'admin' } });
    createPlanMock.mockClear();
    const user = userEvent.setup();
    render(<OpeningBalancesPanel />);

    expect(screen.getByLabelText('Opening date')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Prepare location counts' }));

    expect(createPlanMock).toHaveBeenCalledWith({
      businessDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
  });

  it('shows the owner that a saved opening count is pending while sales may continue', () => {
    useAuthMock.mockReturnValue({ user: { id: 'owner-1', role: 'admin' } });
    sessionsMock.items = [
      {
        id: 'opening-1',
        siteId: 'shop-1',
        siteName: 'Shop 1',
        siteType: 'shop',
        businessDate: '2026-12-28',
        openingCashAmount: 20,
        status: 'draft',
        lines: [],
        corrections: [],
      },
    ];
    render(<OpeningBalancesPanel />);

    expect(screen.getByText(/pending owner approval/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve opening' })).toBeInTheDocument();
  });
});
