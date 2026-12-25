import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';

const {
  policyError,
  idleMutation,
  assignShopMutateAsync,
  revokeShopMutateAsync,
  usersListInvalidate,
  shopAssignmentsInvalidate,
} = vi.hoisted(() => ({
  policyError: Object.assign(
    new Error('Password does not meet security requirements: Password must be at least 8 characters'),
    { data: { errorCode: 'AUTH_PASSWORD_POLICY' } }
  ),
  idleMutation: { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false, error: null },
  assignShopMutateAsync: vi.fn().mockResolvedValue(undefined),
  revokeShopMutateAsync: vi.fn().mockResolvedValue(undefined),
  usersListInvalidate: vi.fn(),
  shopAssignmentsInvalidate: vi.fn(),
}));

vi.mock('@/components/feedback/ToastProvider', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));

vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { id: 'admin-1', role: 'admin', email: 'admin@example.com' },
    tenant: null,
    logout: vi.fn(),
  }),
}));

vi.mock('@/lib/useCriticalMutation', () => ({
  useCriticalMutation: (name: string) => {
    if (name === 'users.assignShop') {
      return { ...idleMutation, mutateAsync: assignShopMutateAsync };
    }
    if (name === 'users.revokeShop') {
      return { ...idleMutation, mutateAsync: revokeShopMutateAsync };
    }
    return idleMutation;
  },
}));

vi.mock('../RolePermissionAudit', () => ({ RolePermissionAudit: () => null }));

vi.mock('@/lib/trpc', () => ({
  trpc: {
    useUtils: () => ({
      users: {
        list: { invalidate: usersListInvalidate },
        shopAssignments: { invalidate: shopAssignmentsInvalidate },
      },
    }),
    sites: {
      list: {
        useQuery: () => ({
          data: {
            items: [
              { id: 'site-1', name: 'Tienda Norte' },
              { id: 'site-2', name: 'Tienda Sur' },
            ],
          },
          isLoading: false,
          error: null,
        }),
      },
    },
    users: {
      list: {
        useQuery: () => ({
          data: {
            items: [
              {
                id: 'cashier-1',
                name: 'Ana Caja',
                email: 'ana@example.com',
                role: 'cashier',
                isActive: true,
                hasPin: false,
              },
            ],
          },
          isLoading: false,
          error: null,
        }),
      },
      shopAssignments: {
        useQuery: () => ({
          data: {
            items: [
              {
                id: 'assign-1',
                userId: 'cashier-1',
                siteId: 'site-1',
                siteName: 'Tienda Norte',
                isActive: true,
                expiresAt: null,
              },
            ],
          },
          isLoading: false,
          error: null,
        }),
      },
      resetPassword: {
        useMutation: () => ({ ...idleMutation, error: policyError }),
      },
    },
  },
}));

import { UsersPage } from '../UsersPage';

describe('UsersPage', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage('es');
  });

  it('shows a password policy rejection in the operator language', async () => {
    render(<UsersPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Restablecer la contraseña de Ana Caja' }));

    expect(
      await screen.findByText(
        'Su nueva contraseña no cumple con la política de seguridad del negocio.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/Password does not meet/)).not.toBeInTheDocument();
  });

  it('assigns a selected shop to a user from the shops modal', async () => {
    render(<UsersPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Gestionar tiendas de Ana Caja' }));

    const shopSelect = await screen.findByLabelText('Tienda');
    fireEvent.change(shopSelect, { target: { value: 'site-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Asignar' }));

    await waitFor(() => {
      expect(assignShopMutateAsync).toHaveBeenCalledWith({
        userId: 'cashier-1',
        siteId: 'site-2',
        expiresAt: null,
      });
    });
  });

  it('revokes an active shop assignment from the shops modal', async () => {
    render(<UsersPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Gestionar tiendas de Ana Caja' }));

    expect(await screen.findByText('Tienda Norte', { selector: 'div' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Revocar' }));

    await waitFor(() => {
      expect(revokeShopMutateAsync).toHaveBeenCalledWith({
        userId: 'cashier-1',
        siteId: 'site-1',
      });
    });
  });
});
