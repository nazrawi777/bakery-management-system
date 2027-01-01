import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Package } from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@puntovivo/server';
import { DataTable, type DataTableColumnDef } from '@/components/tables/DataTable';
import { EmptyState } from '@/components/feedback/EmptyState';
import { TableErrorState } from '@/components/tables/TableErrorState';
import { TableLoadingState } from '@/components/tables/TableLoadingState';
import { Badge } from '@/components/ui';
import { formatNumber } from '@/lib/utils';

type SiteStockReviewItem =
  inferRouterOutputs<AppRouter>['inventory']['reviewSiteStock']['items'][number];

interface SiteStockReviewPanelProps {
  items: SiteStockReviewItem[];
  page: number;
  totalPages: number;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onPageChange: (page: number) => void;
}

export function SiteStockReviewPanel({
  items,
  page,
  totalPages,
  isLoading,
  error,
  onRetry,
  onPageChange,
}: SiteStockReviewPanelProps) {
  const { t } = useTranslation('inventory');
  const columns = useMemo<DataTableColumnDef<SiteStockReviewItem>[]>(
    () => [
      {
        accessorKey: 'siteName',
        header: () => t('reviewStock.columns.site'),
        size: 180,
      },
      {
        accessorKey: 'name',
        header: () => t('reviewStock.columns.product'),
        size: 260,
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-secondary-950">{row.original.name}</p>
            <p className="sku">{row.original.sku}</p>
          </div>
        ),
      },
      {
        accessorKey: 'stock',
        header: () => t('reviewStock.columns.onHand'),
        size: 150,
        meta: { cellClassName: 'num', headerClassName: 'num' },
        cell: ({ row }) => (
          <span className={row.original.stock < 0 ? 'font-semibold text-danger-700' : ''}>
            {formatNumber(row.original.stock)}
          </span>
        ),
      },
      {
        accessorKey: 'minStock',
        header: () => t('reviewStock.columns.minimum'),
        size: 140,
        meta: { cellClassName: 'num', headerClassName: 'num' },
        cell: ({ row }) => formatNumber(row.original.minStock),
      },
      {
        id: 'status',
        header: () => t('reviewStock.columns.status'),
        size: 150,
        cell: ({ row }) => (
          <Badge variant="danger">
            {row.original.stock < 0 ? t('reviewStock.negative') : t('reviewStock.low')}
          </Badge>
        ),
      },
    ],
    [t]
  );

  return (
    <section className="card space-y-4 p-5" aria-labelledby="site-stock-review-title">
      <header>
        <h2 id="site-stock-review-title" className="text-lg font-semibold text-secondary-950">
          {t('reviewStock.title')}
        </h2>
        <p className="mt-1 text-sm text-secondary-600">{t('reviewStock.description')}</p>
      </header>
      {isLoading && <TableLoadingState message={t('reviewStock.loading')} rowCount={4} />}
      {error && (
        <TableErrorState title={t('reviewStock.error')} message={error} onRetry={onRetry} />
      )}
      {!isLoading && !error && items.length === 0 && (
        <EmptyState
          icon={Package}
          title={t('reviewStock.empty')}
          description={t('reviewStock.emptyDescription')}
        />
      )}
      {!isLoading && !error && items.length > 0 && (
        <DataTable
          variant="dense"
          columns={columns}
          data={items}
          getRowId={item => `${item.siteId}:${item.productId}`}
          pageSize={10}
        />
      )}
      {!isLoading && !error && totalPages > 1 && (
        <nav
          className="flex items-center justify-between gap-3"
          aria-label={t('reviewStock.pagination')}
        >
          <button
            className="pv-button-secondary"
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            {t('reviewStock.previous')}
          </button>
          <span className="text-sm text-secondary-600">
            {t('reviewStock.page', { page, totalPages })}
          </span>
          <button
            className="pv-button-secondary"
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
          >
            {t('reviewStock.next')}
          </button>
        </nav>
      )}
    </section>
  );
}
