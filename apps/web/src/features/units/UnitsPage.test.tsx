import { screen } from '@testing-library/react';
import i18next from 'i18next';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { render } from '@/test/utils';

const { useAuthMock, savePackageMock } = vi.hoisted(() => ({
  useAuthMock: vi.fn(),
  savePackageMock: vi.fn(),
}));

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: useAuthMock }));

vi.mock('@/components/feedback/ToastProvider', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));

const conflict = {
  data: {
    errorCode: 'UNIT_ABBREVIATION_CONFLICT',
    errorDetails: { abbreviation: 'UND' },
  },
  message: 'A unit with this abbreviation already exists',
};

vi.mock('@/lib/trpc', () => ({
  trpc: {
    useUtils: () => ({
      units: { list: { invalidate: vi.fn() }, listPackages: { invalidate: vi.fn() } },
    }),
    products: { list: { useQuery: () => ({ data: { items: [{ id: 'flour', name: 'Flour' }] } }) } },
    providers: {
      list: { useQuery: () => ({ data: { items: [{ id: 'supplier-1', name: 'Mill' }] } }) },
    },
    units: {
      list: {
        useQuery: () => ({
          data: { items: [] },
          isLoading: false,
          error: null,
          refetch: vi.fn(),
        }),
      },
      create: {
        useMutation: () => ({
          mutateAsync: vi.fn(),
          isPending: false,
          error: conflict,
          reset: vi.fn(),
        }),
      },
      update: {
        useMutation: () => ({
          mutateAsync: vi.fn(),
          isPending: false,
          error: null,
          reset: vi.fn(),
        }),
      },
      delete: {
        useMutation: () => ({
          mutate: vi.fn(),
          isPending: false,
          error: null,
          reset: vi.fn(),
        }),
      },
      listPackages: { useQuery: () => ({ data: { items: [] }, isLoading: false }) },
      savePackage: { useMutation: () => ({ mutateAsync: savePackageMock, isPending: false }) },
    },
  },
}));

import { UnitsPage } from './UnitsPage';

beforeAll(async () => {
  useAuthMock.mockReturnValue({ user: { id: 'admin-1', role: 'admin' } });
  await i18next.changeLanguage('en');
});

afterAll(async () => {
  await i18next.changeLanguage('am');
});

describe('UnitsPage mutation errors', () => {
  it('renders the localized unit conflict instead of the internal tRPC message', async () => {
    const user = userEvent.setup();
    render(<UnitsPage />);

    await user.click(screen.getByRole('button', { name: 'Add Unit' }));

    expect(
      await screen.findByText(
        'A unit with the abbreviation UND already exists. Edit the existing unit instead.'
      )
    ).toBeVisible();
    expect(
      screen.queryByText('A unit with this abbreviation already exists')
    ).not.toBeInTheDocument();
  });

  it('lets the owner configure a supplier package size for an item', async () => {
    const user = userEvent.setup();
    render(<UnitsPage />);

    await user.selectOptions(screen.getByLabelText('Item'), 'flour');
    await user.selectOptions(screen.getByLabelText('Supplier'), 'supplier-1');
    await user.clear(screen.getByLabelText('Package size'));
    await user.type(screen.getByLabelText('Package size'), '50');
    await user.click(screen.getByRole('button', { name: 'Save package size' }));

    expect(savePackageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: 'flour',
        supplierId: 'supplier-1',
        packageName: 'bag',
        packageSize: 50,
        packageUnit: 'kg',
        baseUnit: 'g',
      })
    );
  });
});
