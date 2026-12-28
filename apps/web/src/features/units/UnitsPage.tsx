import { lazy, Suspense, useState } from 'react';
import type { DataTableColumnDef } from '@/components/tables/DataTable';
import { LoaderCircle, Pencil, Plus, Ruler, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ConfirmModal, Modal } from '@/components/form-controls/Modal';
import { useToast } from '@/components/feedback/ToastProvider';
import { ResourcePage } from '@/components/resources/ResourcePage';
import type { Unit, UserRole } from '@/types';
import { trpc } from '@/lib/trpc';
import { CATALOG_METADATA_INVALIDATIONS, invalidateGroups } from '@/lib/invalidateGroups';
import { useAuth } from '@/features/auth/AuthProvider';
import { onErrorToast } from '@/lib/mutationHelpers';
import { translateServerError } from '@/lib/translateServerError';
import type { UnitFormValues } from './unitForm.types';

import { Badge } from '@/components/ui';

const UnitFormModal = lazy(() =>
  import('@/features/units/UnitFormModal').then(module => ({ default: module.UnitFormModal }))
);
function canManageUnits(role: UserRole | undefined): boolean {
  return role === 'admin';
}
export function UnitsPage() {
  const { t } = useTranslation(['settings', 'unitErrors', 'errors']);
  const { user } = useAuth();
  const toast = useToast();
  const utils = trpc.useUtils();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalInstanceKey, setModalInstanceKey] = useState(0);
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [unitToDelete, setUnitToDelete] = useState<Unit | null>(null);
  const [packageProductId, setPackageProductId] = useState('');
  const [packageSupplierId, setPackageSupplierId] = useState('');
  const [packageName, setPackageName] = useState('bag');
  const [packageSize, setPackageSize] = useState('');
  const [packageUnit, setPackageUnit] = useState<'kg' | 'g' | 'litre' | 'ml' | 'piece'>('kg');
  const [baseUnit, setBaseUnit] = useState<'g' | 'ml' | 'piece'>('g');
  const { data, isLoading, error, refetch } = trpc.units.list.useQuery({
    page: 1,
    perPage: 50,
  });
  const productsQuery = trpc.products.list.useQuery({ page: 1, perPage: 200 });
  const providersQuery = trpc.providers.list.useQuery({ page: 1, perPage: 200 });
  const packagesQuery = trpc.units.listPackages.useQuery({ includeInactive: true });
  const savePackageMutation = trpc.units.savePackage.useMutation({
    onSuccess: async () => {
      await utils.units.listPackages.invalidate();
      setPackageSize('');
      setPackageName('bag');
      toast.success({ title: t('units.packages.saved') });
    },
    onError: onErrorToast(toast, t, { titleKey: 'settings:units.packages.saveError' }),
  });
  const createMutation = trpc.units.create.useMutation({
    onSuccess: async () => {
      await utils.units.list.invalidate();
      handleCloseModal();
      toast.success({
        title: t('units.toast.created'),
      });
    },
    onError: onErrorToast(toast, t, {
      titleKey: 'settings:units.toast.createError',
    }),
  });
  const updateMutation = trpc.units.update.useMutation({
    onSuccess: async () => {
      await invalidateGroups(utils, [...CATALOG_METADATA_INVALIDATIONS, u => u.units.list]);
      handleCloseModal();
      toast.success({
        title: t('units.toast.updated'),
      });
    },
    onError: onErrorToast(toast, t, {
      titleKey: 'settings:units.toast.updateError',
    }),
  });
  const deleteMutation = trpc.units.delete.useMutation({
    onSuccess: async () => {
      await utils.units.list.invalidate();
      setUnitToDelete(null);
      toast.success({
        title: t('units.toast.deleted'),
      });
    },
    onError: onErrorToast(toast, t, {
      titleKey: 'settings:units.toast.deleteError',
    }),
  });
  const canManage = canManageUnits(user?.role);
  const canDelete = user?.role === 'admin';
  const mutationError = createMutation.error ?? updateMutation.error;
  const localizedMutationError = mutationError
    ? translateServerError(mutationError, t, t('errors:server.unknown'))
    : null;
  const units = (data?.items ?? []).map(unit => ({
    ...unit,
    isActive: unit.isActive ?? false,
  })) as Unit[];
  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingUnit(null);
    createMutation.reset();
    updateMutation.reset();
  };
  const handleOpenCreate = () => {
    setEditingUnit(null);
    setModalInstanceKey(current => current + 1);
    setIsModalOpen(true);
  };
  const handleOpenEdit = (unit: Unit) => {
    setEditingUnit(unit);
    setModalInstanceKey(current => current + 1);
    setIsModalOpen(true);
  };
  const handleSubmit = async (values: UnitFormValues) => {
    const trimmedCode = values.standardCode.trim();
    if (editingUnit) {
      await updateMutation.mutateAsync({
        id: editingUnit.id,
        name: values.name,
        abbreviation: values.abbreviation,
        // On edit, '' clears the field (null); a value sets it.
        dimension: values.dimension === '' ? null : values.dimension,
        standardCode: trimmedCode === '' ? null : trimmedCode,
        isActive: values.isActive,
      });
      return;
    }

    // On create, omit blank enrichment fields so the server backfills them
    // from the standards catalog.
    await createMutation.mutateAsync({
      name: values.name,
      abbreviation: values.abbreviation,
      isActive: values.isActive,
      ...(values.dimension !== ''
        ? {
            dimension: values.dimension,
          }
        : {}),
      ...(trimmedCode !== ''
        ? {
            standardCode: trimmedCode,
          }
        : {}),
    });
  };
  const columns: DataTableColumnDef<Unit>[] = [
    {
      accessorKey: 'name',
      header: t('units.columns.unit'),
      size: 220,
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-primary-100 flex items-center justify-center">
            <Ruler className="h-4 w-4 text-primary-700" />
          </div>
          <div>
            <p className="font-medium text-secondary-900">{row.original.name}</p>
          </div>
        </div>
      ),
    },
    {
      accessorKey: 'abbreviation',
      header: t('units.columns.abbreviation'),
      size: 140,
      cell: ({ row }) => (
        <span className="font-medium text-secondary-900">{row.original.abbreviation}</span>
      ),
    },
    {
      id: 'dimension',
      header: t('units.columns.dimension'),
      size: 160,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-sm text-secondary-700">
            {row.original.dimension ? t(`units.dimensions.${row.original.dimension}`) : '—'}
          </span>
          {row.original.standardCode && (
            <span className="font-mono text-[11px] text-secondary-500">
              {row.original.standardCode}
            </span>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'isActive',
      header: t('units.columns.status'),
      size: 100,
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? 'success' : 'neutral'}>
          {row.original.isActive ? t('units.columns.active') : t('units.columns.inactive')}
        </Badge>
      ),
    },
    {
      id: 'actions',
      size: 80,
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <button
            className="btn-ghost btn-icon h-8 w-8"
            onClick={() => handleOpenEdit(row.original)}
            disabled={!canManage}
            aria-label={t('common:actions.edit')}
            title={t('common:actions.edit')}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>
          {canDelete && (
            <button
              className="btn-ghost btn-icon h-8 w-8 text-danger-500 hover:text-danger-700"
              onClick={() => setUnitToDelete(row.original)}
              aria-label={t('common:actions.delete')}
              title={t('common:actions.delete')}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      ),
    },
  ];
  return (
    <>
      <section
        className="mb-6 rounded-xl border border-secondary-200 bg-white p-5"
        aria-labelledby="unit-package-title"
      >
        <div className="mb-4">
          <h2 id="unit-package-title" className="text-lg font-semibold text-secondary-900">
            {t('units.packages.title')}
          </h2>
          <p className="mt-1 text-sm text-secondary-600">{t('units.packages.description')}</p>
        </div>
        <form
          className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"
          onSubmit={event => {
            event.preventDefault();
            if (!packageProductId || !packageSize || !canManage) return;
            const currentPackage = packagesQuery.data?.items.find(
              item =>
                item.isActive &&
                item.productId === packageProductId &&
                item.supplierId === (packageSupplierId || null)
            );
            void savePackageMutation.mutateAsync({
              ...(currentPackage ? { id: currentPackage.id } : {}),
              productId: packageProductId,
              supplierId: packageSupplierId || null,
              packageName,
              packageSize: Number(packageSize),
              packageUnit,
              baseUnit,
              isActive: true,
            });
          }}
        >
          <label className="form-field">
            <span className="form-label">{t('units.packages.product')}</span>
            <select
              className="input"
              value={packageProductId}
              onChange={event => setPackageProductId(event.target.value)}
              required
              disabled={!canManage}
            >
              <option value="">{t('units.packages.chooseProduct')}</option>
              {(productsQuery.data?.items ?? []).map(product => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span className="form-label">{t('units.packages.supplier')}</span>
            <select
              className="input"
              value={packageSupplierId}
              onChange={event => setPackageSupplierId(event.target.value)}
              disabled={!canManage}
            >
              <option value="">{t('units.packages.anySupplier')}</option>
              {(providersQuery.data?.items ?? []).map(provider => (
                <option key={provider.id} value={provider.id}>
                  {provider.name}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span className="form-label">{t('units.packages.packageName')}</span>
            <input
              className="input"
              value={packageName}
              onChange={event => setPackageName(event.target.value)}
              maxLength={64}
              required
              disabled={!canManage}
            />
          </label>
          <label className="form-field">
            <span className="form-label">{t('units.packages.packageSize')}</span>
            <div className="flex gap-2">
              <input
                className="input min-w-0"
                type="number"
                min="0.000001"
                step="any"
                value={packageSize}
                onChange={event => setPackageSize(event.target.value)}
                required
                disabled={!canManage}
              />
              <select
                className="input w-28"
                value={packageUnit}
                onChange={event => {
                  const next = event.target.value as typeof packageUnit;
                  setPackageUnit(next);
                  setBaseUnit(
                    next === 'litre' || next === 'ml' ? 'ml' : next === 'piece' ? 'piece' : 'g'
                  );
                }}
                disabled={!canManage}
              >
                <option value="kg">kg</option>
                <option value="g">g</option>
                <option value="litre">litre</option>
                <option value="ml">ml</option>
                <option value="piece">piece</option>
              </select>
            </div>
          </label>
          <label className="form-field">
            <span className="form-label">{t('units.packages.baseUnit')}</span>
            <select
              className="input"
              value={baseUnit}
              onChange={event => setBaseUnit(event.target.value as typeof baseUnit)}
              disabled={!canManage}
            >
              <option value="g">g</option>
              <option value="ml">ml</option>
              <option value="piece">piece</option>
            </select>
          </label>
          <div className="flex items-end">
            <button
              className="btn-primary"
              type="submit"
              disabled={
                !canManage || savePackageMutation.isPending || !packageProductId || !packageSize
              }
            >
              {savePackageMutation.isPending
                ? t('units.packages.saving')
                : t('units.packages.save')}
            </button>
          </div>
        </form>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead>
              <tr className="border-b border-secondary-200 text-secondary-600">
                <th className="py-2 pr-3">{t('units.packages.product')}</th>
                <th className="py-2 pr-3">{t('units.packages.supplier')}</th>
                <th className="py-2 pr-3">{t('units.packages.packageSize')}</th>
                <th className="py-2">{t('units.packages.status')}</th>
              </tr>
            </thead>
            <tbody>
              {(packagesQuery.data?.items ?? []).map(item => {
                const product = productsQuery.data?.items.find(row => row.id === item.productId);
                const provider = providersQuery.data?.items.find(row => row.id === item.supplierId);
                return (
                  <tr key={item.id} className="border-b border-secondary-100">
                    <td className="py-2 pr-3">{product?.name ?? item.productId}</td>
                    <td className="py-2 pr-3">
                      {provider?.name ?? t('units.packages.anySupplier')}
                    </td>
                    <td className="py-2 pr-3">
                      {item.packageName}: {item.packageSize} {item.packageUnit} = {item.baseUnit}
                    </td>
                    <td className="py-2">
                      {item.isActive ? t('units.columns.active') : t('units.columns.inactive')}
                    </td>
                  </tr>
                );
              })}
              {!packagesQuery.isLoading && (packagesQuery.data?.items.length ?? 0) === 0 && (
                <tr>
                  <td className="py-3 text-secondary-500" colSpan={4}>
                    {t('units.packages.empty')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <ResourcePage
        title={t('units.title')}
        action={
          <button
            className="btn-primary flex items-center gap-2"
            onClick={handleOpenCreate}
            disabled={!canManage}
          >
            <Plus className="h-5 w-5" />
            {t('units.add')}
          </button>
        }
        columns={columns}
        data={units}
        isLoading={isLoading}
        error={error?.message ?? null}
        searchKey="name"
        searchPlaceholder={t('units.search')}
        loadingMessage={t('units.loading')}
        onRetry={() => {
          void refetch();
        }}
      />

      {isModalOpen ? (
        <Suspense
          fallback={
            <Modal
              isOpen
              onClose={handleCloseModal}
              title={t('units.form.loadingTitle')}
              size="lg"
              closeOnBackdrop={false}
              closeOnEsc={false}
              showCloseButton={false}
            >
              <div
                className="flex min-h-52 flex-col items-center justify-center gap-3 text-center"
                role="status"
              >
                <LoaderCircle
                  className="h-6 w-6 animate-spin text-primary-700"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-secondary-700">
                  {t('units.form.loadingMessage')}
                </p>
              </div>
            </Modal>
          }
        >
          <UnitFormModal
            key={`${editingUnit?.id ?? 'new-unit'}-${modalInstanceKey}`}
            isOpen
            unit={editingUnit}
            isSaving={createMutation.isPending || updateMutation.isPending}
            error={localizedMutationError}
            onClose={handleCloseModal}
            onSubmit={handleSubmit}
          />
        </Suspense>
      ) : null}

      <ConfirmModal
        isOpen={!!unitToDelete}
        onClose={() => setUnitToDelete(null)}
        onConfirm={() => {
          if (unitToDelete) {
            deleteMutation.mutate({
              id: unitToDelete.id,
            });
          }
        }}
        title={t('units.delete.title')}
        message={t('units.delete.description')}
        confirmText={t('units.delete.title')}
        loading={deleteMutation.isPending}
      />
    </>
  );
}
