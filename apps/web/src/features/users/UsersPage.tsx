import { useState } from 'react';
import type { DataTableColumnDef } from '@/components/tables/DataTable';
import { Fingerprint, KeyRound, Pencil, Plus, Store, UserRound } from 'lucide-react';
import { USER_ROLES } from '@puntovivo/shared/roles';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Modal, ModalButton } from '@/components/form-controls/Modal';
import { useToast } from '@/components/feedback/ToastProvider';
import { DataTable } from '@/components/tables/DataTable';
import { TableErrorState } from '@/components/tables/TableErrorState';
import { TableLoadingState } from '@/components/tables/TableLoadingState';
import type { User, UserRole } from '@/types';
import { trpc } from '@/lib/trpc';
import { useCriticalMutation } from '@/lib/useCriticalMutation';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  formatPasswordPolicyRequirements,
  getPasswordRequirementMessage,
  normalizePasswordPolicy,
  translatePasswordRequirement,
  type PasswordPolicy,
} from '@/features/auth/passwordPolicy';
import { usePasswordPolicyRefresh } from '@/features/auth/usePasswordPolicyRefresh';
import { onErrorToast } from '@/lib/mutationHelpers';
import { translateServerError } from '@/lib/translateServerError';
import { RolePermissionAudit } from './RolePermissionAudit';
import { StaffPinModal } from './StaffPinModal';
import { Badge } from '@/components/ui';
type ManagedUser = User & {
  hasPin: boolean;
};
interface UserFormValues {
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
  password: string;
  siteIds: string[];
}
const createDefaultValues: UserFormValues = {
  email: '',
  name: '',
  role: 'cashier',
  isActive: true,
  password: '',
  siteIds: [],
};
function mapUserToForm(user: User | null): UserFormValues {
  if (!user) {
    return createDefaultValues;
  }
  return {
    email: user.email,
    name: user.name,
    role: user.role,
    isActive: user.isActive ?? true,
    password: '',
    siteIds: [],
  };
}
interface SiteOption {
  id: string;
  name: string;
}
interface UserFormModalProps {
  isOpen: boolean;
  user: User | null;
  sites: SiteOption[];
  passwordPolicy: PasswordPolicy;
  isSaving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: UserFormValues) => Promise<void>;
}
function UserFormModal({
  isOpen,
  user,
  sites,
  passwordPolicy,
  isSaving,
  error,
  onClose,
  onSubmit,
}: UserFormModalProps) {
  const { t, i18n } = useTranslation(['settings', 'common']);
  const form = useForm<UserFormValues>({
    defaultValues: mapUserToForm(user),
  });
  const handleSubmit = form.handleSubmit(onSubmit);
  const isCreate = !user;
  const selectedRole = form.watch('role');
  const selectedSiteIds = form.watch('siteIds');
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isCreate ? t('users.form.createTitle') : t('users.form.editTitle')}
      footer={
        <>
          <ModalButton onClick={onClose} disabled={isSaving}>
            {t('users.form.cancel')}
          </ModalButton>
          <ModalButton variant="primary" onClick={handleSubmit} disabled={isSaving}>
            {isSaving
              ? t('users.form.submitting')
              : isCreate
                ? t('users.form.create')
                : t('users.form.save')}
          </ModalButton>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="user-name" className="label">
            {t('users.form.name')}
          </label>
          <input
            id="user-name"
            className="input mt-1"
            {...form.register('name', {
              required: t('users.form.nameRequired'),
            })}
          />
        </div>

        <div>
          <label htmlFor="user-email" className="label">
            {t('users.form.email')}
          </label>
          <input
            id="user-email"
            type="email"
            className="input mt-1"
            {...form.register('email', {
              required: t('users.form.emailRequired'),
            })}
          />
        </div>

        <div>
          <label htmlFor="user-role" className="label">
            {t('users.form.role')}
          </label>
          <select id="user-role" className="input mt-1" {...form.register('role')}>
            {USER_ROLES.map(role => (
              <option key={role} value={role}>
                {t(`users.roles.${role}`)}
              </option>
            ))}
          </select>
        </div>

        {isCreate && selectedRole !== 'admin' && sites.length > 0 && (
          <div>
            <div className="flex items-center justify-between">
              <span className="label">{t('users.form.shops')}</span>
              <button
                type="button"
                className="text-xs font-medium text-primary-600 hover:text-primary-700"
                onClick={() =>
                  form.setValue(
                    'siteIds',
                    sites.map(site => site.id)
                  )
                }
              >
                {t('users.form.assignAllShops')}
              </button>
            </div>
            <div className="mt-2 space-y-1.5 rounded-lg border border-secondary-200 p-2.5">
              {sites.map(site => {
                const checked = selectedSiteIds.includes(site.id);
                return (
                  <label key={site.id} className="flex items-center gap-2 text-sm text-secondary-700">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-secondary-300"
                      checked={checked}
                      onChange={event => {
                        const next = event.target.checked
                          ? [...selectedSiteIds, site.id]
                          : selectedSiteIds.filter(id => id !== site.id);
                        form.setValue('siteIds', next);
                      }}
                    />
                    {site.name}
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <label className="flex items-center gap-3 text-sm text-secondary-700">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-secondary-300"
            {...form.register('isActive')}
          />
          {t('users.form.isActive')}
        </label>

        {isCreate && (
          <div>
            <label htmlFor="user-password" className="label">
              {t('users.form.initialPassword')}
            </label>
            <input
              id="user-password"
              type="password"
              className="input mt-1"
              {...form.register('password', {
                required: t('users.form.passwordRequired'),
                validate: value =>
                  getPasswordRequirementMessage(
                    value,
                    (key, params) => translatePasswordRequirement(t, key, params),
                    passwordPolicy
                  ) ?? true,
              })}
            />
            <p className="mt-1 text-xs text-fg2">
              {formatPasswordPolicyRequirements(passwordPolicy, t, i18n.language)}
            </p>
            {form.formState.errors.password && (
              <p className="mt-1 text-sm text-danger-500">
                {form.formState.errors.password.message}
              </p>
            )}
          </div>
        )}

        {error && <p className="text-sm text-danger-500">{error}</p>}
      </form>
    </Modal>
  );
}
interface ResetPasswordModalProps {
  isOpen: boolean;
  user: User | null;
  passwordPolicy: PasswordPolicy;
  isSaving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (password: string) => Promise<void>;
}
function ResetPasswordModal({
  isOpen,
  user,
  passwordPolicy,
  isSaving,
  error,
  onClose,
  onSubmit,
}: ResetPasswordModalProps) {
  const { t, i18n } = useTranslation(['settings', 'common']);
  const form = useForm<{
    password: string;
  }>({
    defaultValues: {
      password: '',
    },
  });
  const handleSubmit = form.handleSubmit(async values => {
    await onSubmit(values.password);
  });
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('users.resetPassword.title')}
      footer={
        <>
          <ModalButton onClick={onClose} disabled={isSaving}>
            {t('users.form.cancel')}
          </ModalButton>
          <ModalButton variant="primary" onClick={handleSubmit} disabled={isSaving}>
            {isSaving ? t('users.form.submitting') : t('users.resetPassword.submit')}
          </ModalButton>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <p className="text-sm text-secondary-600">
          {t('users.resetPassword.description')}{' '}
          {user?.name ?? t('users.resetPassword.fallbackUser')}.
        </p>
        <div>
          <label htmlFor="reset-password" className="label">
            {t('users.resetPassword.newPassword')}
          </label>
          <input
            id="reset-password"
            type="password"
            className="input mt-1"
            {...form.register('password', {
              required: t('users.form.passwordRequired'),
              validate: value =>
                getPasswordRequirementMessage(
                  value,
                  (key, params) => translatePasswordRequirement(t, key, params),
                  passwordPolicy
                ) ?? true,
            })}
          />
          <p className="mt-1 text-xs text-fg2">
            {formatPasswordPolicyRequirements(passwordPolicy, t, i18n.language)}
          </p>
          {form.formState.errors.password && (
            <p className="mt-1 text-sm text-danger-500">{form.formState.errors.password.message}</p>
          )}
        </div>
        {error && <p className="text-sm text-danger-500">{error}</p>}
      </form>
    </Modal>
  );
}
function canManageUsers(role: UserRole | undefined): boolean {
  return role === 'admin';
}
export function UsersPage() {
  const { t } = useTranslation(['settings', 'errors']);
  const { user: currentUser, tenant, logout } = useAuth();
  const passwordPolicy = normalizePasswordPolicy(tenant?.settings?.passwordPolicy);
  const toast = useToast();
  const utils = trpc.useUtils();
  const refreshPasswordPolicy = usePasswordPolicyRefresh();
  const usersQuery = trpc.users.list.useQuery({
    page: 1,
    perPage: 50,
  });
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [passwordUser, setPasswordUser] = useState<User | null>(null);
  const [pinUser, setPinUser] = useState<ManagedUser | null>(null);
  const [shopsUser, setShopsUser] = useState<ManagedUser | null>(null);
  const [assignSiteId, setAssignSiteId] = useState('');
  const [assignExpiresAt, setAssignExpiresAt] = useState('');
  const sitesQuery = trpc.sites.list.useQuery(undefined, { enabled: canManageUsers(currentUser?.role) });
  const tenantSites: SiteOption[] = (sitesQuery.data?.items ?? []).map(s => ({ id: s.id, name: s.name }));
  const assignmentsQuery = trpc.users.shopAssignments.useQuery(
    { userId: shopsUser?.id },
    { enabled: Boolean(shopsUser) }
  );
  const canManage = canManageUsers(currentUser?.role);
  const users: ManagedUser[] = (usersQuery.data?.items ?? []).map(user => ({
    ...user,
    isActive: user.isActive ?? true,
    hasPin: user.hasPin,
  }));
  const createMutation = useCriticalMutation('users.create', {
    onSuccess: async () => {
      await utils.users.list.invalidate();
      setIsUserModalOpen(false);
      setEditingUser(null);
      toast.success({
        title: t('users.toast.created'),
      });
    },
    onError: error => {
      refreshPasswordPolicy(error);
      onErrorToast(toast, t, { titleKey: 'settings:users.toast.createError' })(error);
    },
  });
  const updateMutation = useCriticalMutation('users.update', {
    onSuccess: async (_data, variables) => {
      await utils.users.list.invalidate();
      setIsUserModalOpen(false);
      setEditingUser(null);
      const updatedOwnClaims =
        variables.id === currentUser?.id &&
        ((variables.email !== undefined && variables.email !== currentUser.email) ||
          (variables.role !== undefined && variables.role !== currentUser.role));
      if (updatedOwnClaims) {
        toast.success({
          title: t('users.toast.updated'),
          description: t('users.toast.claimsChanged'),
        });
        await logout();
        return;
      }
      toast.success({
        title: t('users.toast.updated'),
      });
    },
    onError: error => {
      refreshPasswordPolicy(error);
      onErrorToast(toast, t, { titleKey: 'settings:users.toast.updateError' })(error);
    },
  });
  const resetPasswordMutation = trpc.users.resetPassword.useMutation({
    onSuccess: async (_data, variables) => {
      setPasswordUser(null);
      if (variables.id === currentUser?.id) {
        toast.success({
          title: t('users.toast.passwordReset'),
          description: t('users.toast.passwordChanged'),
        });
        await logout();
        return;
      }
      toast.success({
        title: t('users.toast.passwordReset'),
      });
    },
    onError: error => {
      refreshPasswordPolicy(error);
      onErrorToast(toast, t, { titleKey: 'settings:users.toast.updateError' })(error);
    },
  });
  const setStaffPinMutation = useCriticalMutation('users.setStaffPin', {
    onSuccess: async data => {
      await utils.users.list.invalidate();
      setPinUser(null);
      toast.success({
        title: data.hasPin ? t('users.toast.pinSaved') : t('users.toast.pinCleared'),
      });
    },
    onError: onErrorToast(toast, t, {
      titleKey: 'settings:users.toast.pinError',
    }),
  });
  const assignShopMutation = useCriticalMutation('users.assignShop', {
    onSuccess: async () => {
      await utils.users.shopAssignments.invalidate();
      setAssignExpiresAt('');
      toast.success({ title: t('users.shops.assignedToast') });
    },
    onError: onErrorToast(toast, t, {
      titleKey: 'settings:users.shops.assignError',
    }),
  });
  const revokeShopMutation = useCriticalMutation('users.revokeShop', {
    onSuccess: async () => {
      await utils.users.shopAssignments.invalidate();
      toast.success({ title: t('users.shops.revokedToast') });
    },
    onError: onErrorToast(toast, t, {
      titleKey: 'settings:users.shops.revokeError',
    }),
  });
  const columns: DataTableColumnDef<ManagedUser>[] = [
    {
      accessorKey: 'name',
      header: t('users.columns.user'),
      size: 220,
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-100">
            <UserRound className="h-4 w-4 text-primary-700" />
          </div>
          <div>
            <p className="font-medium text-secondary-900">{row.original.name}</p>
            <p className="text-xs text-secondary-500">{row.original.email}</p>
          </div>
        </div>
      ),
    },
    {
      accessorKey: 'role',
      header: t('users.columns.role'),
      size: 120,
      cell: ({ row }) => <span>{t(`users.roles.${row.original.role}`)}</span>,
    },
    {
      accessorKey: 'hasPin',
      header: t('users.columns.pin'),
      size: 140,
      cell: ({ row }) => (
        <Badge variant={row.original.hasPin ? 'success' : 'neutral'}>
          {row.original.hasPin ? t('users.columns.pinConfigured') : t('users.columns.pinMissing')}
        </Badge>
      ),
    },
    {
      accessorKey: 'isActive',
      header: t('users.columns.status'),
      size: 160,
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? 'success' : 'neutral'}>
          {row.original.isActive ? t('users.columns.active') : t('users.columns.inactive')}
        </Badge>
      ),
    },
    {
      id: 'actions',
      size: 120,
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <button
            className="btn-ghost btn-icon h-8 w-8"
            aria-label={t('users.actions.edit', {
              name: row.original.name,
            })}
            title={t('users.actions.edit', {
              name: row.original.name,
            })}
            onClick={() => {
              setEditingUser(row.original);
              setIsUserModalOpen(true);
            }}
            disabled={!canManage}
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            className="btn-ghost btn-icon h-8 w-8"
            aria-label={t('users.actions.resetPassword', {
              name: row.original.name,
            })}
            title={t('users.actions.resetPassword', {
              name: row.original.name,
            })}
            onClick={() => setPasswordUser(row.original)}
            disabled={!canManage}
          >
            <KeyRound className="h-4 w-4" />
          </button>
          <button
            className="btn-ghost btn-icon h-8 w-8"
            aria-label={t('users.actions.managePin', {
              name: row.original.name,
            })}
            title={t('users.actions.managePin', {
              name: row.original.name,
            })}
            onClick={() => setPinUser(row.original)}
            disabled={!canManage}
          >
            <Fingerprint className="h-4 w-4" />
          </button>
          {row.original.role !== 'admin' && (
            <button
              className="btn-ghost btn-icon h-8 w-8"
              aria-label={t('users.actions.manageShops', {
                name: row.original.name,
              })}
              title={t('users.actions.manageShops', {
                name: row.original.name,
              })}
              onClick={() => {
                setShopsUser(row.original);
                setAssignSiteId(tenantSites[0]?.id ?? '');
                setAssignExpiresAt('');
              }}
              disabled={!canManage}
            >
              <Store className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];
  const handleSubmitUser = async (values: UserFormValues) => {
    if (editingUser) {
      await updateMutation.mutateAsync({
        id: editingUser.id,
        email: values.email,
        name: values.name,
        role: values.role,
        isActive: values.isActive,
      });
      return;
    }
    await createMutation.mutateAsync({
      email: values.email,
      name: values.name,
      password: values.password,
      role: values.role,
      isActive: values.isActive,
      ...(values.role !== 'admin' && values.siteIds.length > 0 ? { siteIds: values.siteIds } : {}),
    });
  };
  if (!canManage) {
    return (
      <div className="space-y-6">
        <div>
          <h1 data-shell-title className="text-2xl font-bold text-secondary-900">
            {t('users.title')}
          </h1>
          <p className="mt-1 text-sm text-secondary-500">{t('users.description')}</p>
        </div>
        <div className="rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700">
          {t('users.permissionNote')}
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 data-shell-title className="text-2xl font-bold text-secondary-900">
            {t('users.title')}
          </h1>
          <p className="mt-1 text-sm text-secondary-500">{t('users.description')}</p>
        </div>
        <button
          className="btn-primary flex items-center gap-2"
          onClick={() => {
            setEditingUser(null);
            setIsUserModalOpen(true);
          }}
          disabled={!canManage}
        >
          <Plus className="h-5 w-5" />
          {t('users.add')}
        </button>
      </div>

      <div className="card p-6">
        {usersQuery.isLoading && <TableLoadingState message={t('users.loading')} />}
        {usersQuery.error && (
          <TableErrorState
            title={t('users.error')}
            message={usersQuery.error.message}
            onRetry={() => {
              void usersQuery.refetch();
            }}
          />
        )}
        {!usersQuery.isLoading && !usersQuery.error && (
          <DataTable
            columns={columns}
            data={users}
            searchKey="name"
            searchPlaceholder={t('users.search')}
            pageSize={10}
          />
        )}
      </div>

      <RolePermissionAudit />

      {isUserModalOpen && (
        <UserFormModal
          key={editingUser?.id ?? 'new-user'}
          isOpen
          user={editingUser}
          sites={tenantSites}
          passwordPolicy={passwordPolicy}
          isSaving={createMutation.isPending || updateMutation.isPending}
          error={
            createMutation.error || updateMutation.error
              ? translateServerError(
                  createMutation.error ?? updateMutation.error,
                  t,
                  t('errors:server.unknown')
                )
              : null
          }
          onClose={() => {
            setIsUserModalOpen(false);
            setEditingUser(null);
          }}
          onSubmit={handleSubmitUser}
        />
      )}

      <ResetPasswordModal
        key={passwordUser?.id ?? 'reset-user'}
        isOpen={!!passwordUser}
        user={passwordUser}
        passwordPolicy={passwordPolicy}
        isSaving={resetPasswordMutation.isPending}
        error={
          resetPasswordMutation.error
            ? translateServerError(resetPasswordMutation.error, t, t('errors:server.unknown'))
            : null
        }
        onClose={() => setPasswordUser(null)}
        onSubmit={async password => {
          if (!passwordUser) {
            return;
          }
          await resetPasswordMutation.mutateAsync({
            id: passwordUser.id,
            newPassword: password,
          });
        }}
      />

      <StaffPinModal
        key={pinUser?.id ?? 'staff-pin-closed'}
        user={pinUser}
        isSaving={setStaffPinMutation.isPending}
        error={setStaffPinMutation.error?.message ?? null}
        onClose={() => setPinUser(null)}
        onSubmit={async pin => {
          if (!pinUser) {
            return;
          }
          try {
            await setStaffPinMutation.mutateAsync({
              id: pinUser.id,
              pin,
            });
          } catch {
            // The mutation error remains rendered in the modal and toast.
          }
        }}
      />

      {shopsUser && (
        <Modal
          isOpen
          onClose={() => setShopsUser(null)}
          title={t('users.shops.title', { name: shopsUser.name })}
          footer={
            <ModalButton onClick={() => setShopsUser(null)}>
              {t('users.form.cancel')}
            </ModalButton>
          }
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[160px] flex-1">
                <label htmlFor="assign-shop-select" className="label">
                  {t('users.shops.shop')}
                </label>
                <select
                  id="assign-shop-select"
                  className="input mt-1"
                  value={assignSiteId || tenantSites[0]?.id || ''}
                  onChange={event => setAssignSiteId(event.target.value)}
                >
                  {tenantSites.map(site => (
                    <option key={site.id} value={site.id}>
                      {site.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-w-[160px] flex-1">
                <label htmlFor="assign-shop-expires" className="label">
                  {t('users.shops.expiresAt')}
                </label>
                <input
                  id="assign-shop-expires"
                  type="datetime-local"
                  className="input mt-1"
                  value={assignExpiresAt}
                  onChange={event => setAssignExpiresAt(event.target.value)}
                />
              </div>
              <ModalButton
                variant="primary"
                disabled={assignShopMutation.isPending || !(assignSiteId || tenantSites[0]?.id)}
                onClick={async () => {
                  const siteId = assignSiteId || tenantSites[0]?.id;
                  if (!siteId) return;
                  await assignShopMutation.mutateAsync({
                    userId: shopsUser.id,
                    siteId,
                    expiresAt: assignExpiresAt ? new Date(assignExpiresAt).toISOString() : null,
                  });
                }}
              >
                {t('users.shops.assign')}
              </ModalButton>
            </div>

            {tenantSites.length > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  className="text-xs font-medium text-primary-600 hover:text-primary-700"
                  disabled={assignShopMutation.isPending}
                  onClick={async () => {
                    const expiresAt = assignExpiresAt
                      ? new Date(assignExpiresAt).toISOString()
                      : null;
                    for (const site of tenantSites) {
                      await assignShopMutation.mutateAsync({
                        userId: shopsUser.id,
                        siteId: site.id,
                        expiresAt,
                      });
                    }
                  }}
                >
                  {t('users.form.assignAllShops')}
                </button>
              </div>
            )}

            <div className="divide-y divide-secondary-200 rounded-lg border border-secondary-200">
              {(assignmentsQuery.data?.items ?? []).length === 0 ? (
                <p className="p-3 text-sm text-secondary-500">{t('users.shops.empty')}</p>
              ) : (
                (assignmentsQuery.data?.items ?? []).map(item => (
                  <div key={item.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                    <div>
                      <div className="font-medium text-secondary-900">{item.siteName}</div>
                      <div className="text-xs text-secondary-500">
                        {item.isActive ? t('users.columns.active') : t('users.columns.inactive')}
                        {item.expiresAt
                          ? ` · ${t('users.shops.expiresLabel', { date: item.expiresAt.slice(0, 10) })}`
                          : ''}
                      </div>
                    </div>
                    {item.isActive && (
                      <ModalButton
                        disabled={revokeShopMutation.isPending}
                        onClick={() =>
                          void revokeShopMutation.mutateAsync({
                            userId: shopsUser.id,
                            siteId: item.siteId,
                          })
                        }
                      >
                        {t('users.shops.revoke')}
                      </ModalButton>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
