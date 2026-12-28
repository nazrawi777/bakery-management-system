import { useContext, useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { Button } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { TenantContext } from '@/features/tenant/TenantContext';
import { trpc } from '@/lib/trpc';
import { parseNumber } from './productForm.helpers';
import type { MarginAmountField, MarginPercentField, PricingField } from './productForm.types';
import type { UseProductFormReturn } from './useProductForm';

interface PricingTierSectionProps {
  title: string;
  priceField: UseFormRegisterReturn<PricingField>;
  percentField: UseFormRegisterReturn<MarginPercentField>;
  amountField: UseFormRegisterReturn<MarginAmountField>;
  onPriceChange: (value: number) => void;
  onPercentChange: (value: number) => void;
  onAmountChange: (value: number) => void;
}

interface ProductPricingTabProps {
  formBundle: UseProductFormReturn;
  productId: string | null;
}

export function ProductPricingTab({ formBundle, productId }: ProductPricingTabProps) {
  const { t } = useTranslation('products');
  const currentSite = useContext(TenantContext)?.currentSite ?? null;
  const { user } = useAuth();
  const { form, costField, initialCostField, syncAllTiersFromCost, syncTier } = formBundle;
  return (
    <div id="product-tabpanel-pricing" role="tabpanel" aria-labelledby="product-tab-pricing">
      {user?.role === 'admin' && productId && currentSite && (
        <SitePriceEditor
          productId={productId}
          siteId={currentSite.id}
          siteName={currentSite.name}
          fallbackPrice={form.getValues('price')}
        />
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="pv-field">
          <label htmlFor="product-cost" className="label">
            {t('form.fields.cost')}
          </label>
          <input
            id="product-cost"
            type="number"
            step="0.01"
            min="0"
            className="pv-input"
            {...costField}
            onChange={event => {
              costField.onChange(event);
              syncAllTiersFromCost(parseNumber(event.target.value));
            }}
          />
        </div>
        <div className="pv-field">
          <label htmlFor="product-initial-cost" className="label">
            {t('form.fields.initialCost')}
          </label>
          <input
            id="product-initial-cost"
            type="number"
            step="0.01"
            min="0"
            className="pv-input"
            {...initialCostField}
          />
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-secondary-200 p-4">
        <PricingTierSection
          title={t('form.fields.priceTier1')}
          priceField={form.register('price', { min: 0, valueAsNumber: true })}
          percentField={form.register('marginPercent1', { min: 0, valueAsNumber: true })}
          amountField={form.register('marginAmount1', { min: 0, valueAsNumber: true })}
          onPriceChange={value =>
            syncTier('price', 'marginPercent1', 'marginAmount1', { price: value })
          }
          onPercentChange={value =>
            syncTier('price', 'marginPercent1', 'marginAmount1', { marginPercent: value })
          }
          onAmountChange={value =>
            syncTier('price', 'marginPercent1', 'marginAmount1', { marginAmount: value })
          }
        />
        <PricingTierSection
          title={t('form.fields.priceTier2')}
          priceField={form.register('price2', { min: 0, valueAsNumber: true })}
          percentField={form.register('marginPercent2', { min: 0, valueAsNumber: true })}
          amountField={form.register('marginAmount2', { min: 0, valueAsNumber: true })}
          onPriceChange={value =>
            syncTier('price2', 'marginPercent2', 'marginAmount2', { price: value })
          }
          onPercentChange={value =>
            syncTier('price2', 'marginPercent2', 'marginAmount2', { marginPercent: value })
          }
          onAmountChange={value =>
            syncTier('price2', 'marginPercent2', 'marginAmount2', { marginAmount: value })
          }
        />
        <PricingTierSection
          title={t('form.fields.priceTier3')}
          priceField={form.register('price3', { min: 0, valueAsNumber: true })}
          percentField={form.register('marginPercent3', { min: 0, valueAsNumber: true })}
          amountField={form.register('marginAmount3', { min: 0, valueAsNumber: true })}
          onPriceChange={value =>
            syncTier('price3', 'marginPercent3', 'marginAmount3', { price: value })
          }
          onPercentChange={value =>
            syncTier('price3', 'marginPercent3', 'marginAmount3', { marginPercent: value })
          }
          onAmountChange={value =>
            syncTier('price3', 'marginPercent3', 'marginAmount3', { marginAmount: value })
          }
        />
      </div>
    </div>
  );
}

function SitePriceEditor({
  productId,
  siteId,
  siteName,
  fallbackPrice,
}: {
  productId: string;
  siteId: string;
  siteName: string;
  fallbackPrice: number;
}) {
  const { t } = useTranslation('products');
  const utils = trpc.useUtils();
  const query = trpc.products.sitePrices.useQuery(
    { productId: productId ?? '', siteId },
    { enabled: Boolean(productId && siteId) }
  );
  const setPrice = trpc.products.setSitePrice.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.products.sitePrices.invalidate(),
        utils.products.list.invalidate(),
        utils.products.getById.invalidate(),
      ]);
    },
  });
  const savedPrice = query.data?.items[0]?.price;
  const [price, setLocalPrice] = useState(fallbackPrice);
  useEffect(() => setLocalPrice(savedPrice ?? fallbackPrice), [fallbackPrice, savedPrice]);
  return (
    <section className="mb-4 rounded-xl border border-secondary-200 p-4" aria-label={t('form.sitePrice.title')}>
      <div className="mb-3">
        <h3 className="font-medium">{t('form.sitePrice.title')}</h3>
        <p className="text-sm text-secondary-600">{t('form.sitePrice.site', { site: siteName })}</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="pv-field min-w-40">
          <label htmlFor="product-site-price" className="label">{t('form.sitePrice.price')}</label>
          <input
            id="product-site-price"
            type="number"
            min="0"
            step="0.01"
            className="pv-input"
            value={price}
            onChange={event => setLocalPrice(Number(event.target.value))}
          />
        </div>
        <Button
          type="button"
          disabled={setPrice.isPending || query.isLoading || !Number.isFinite(price) || price < 0}
          onClick={() => setPrice.mutate({ productId, siteId, price })}
        >
          {t('form.sitePrice.save')}
        </Button>
      </div>
    </section>
  );
}

function PricingTierSection({
  title,
  priceField,
  percentField,
  amountField,
  onPriceChange,
  onPercentChange,
  onAmountChange,
}: PricingTierSectionProps) {
  const { t } = useTranslation('products');
  const id = useId();
  return (
    <fieldset className="grid gap-4 md:grid-cols-3">
      <legend className="mb-3 text-sm font-medium text-secondary-900">{title}</legend>
      <div className="pv-field">
        <label htmlFor={`${id}-percent`} className="label">
          {t('form.fields.marginPercent')}
        </label>
        <input
          id={`${id}-percent`}
          type="number"
          step="0.01"
          min="0"
          className="pv-input"
          {...percentField}
          onChange={event => {
            percentField.onChange(event);
            onPercentChange(parseNumber(event.target.value));
          }}
        />
      </div>
      <div className="pv-field">
        <label htmlFor={`${id}-amount`} className="label">
          {t('form.fields.marginAmount')}
        </label>
        <input
          id={`${id}-amount`}
          type="number"
          step="0.01"
          min="0"
          className="pv-input"
          {...amountField}
          onChange={event => {
            amountField.onChange(event);
            onAmountChange(parseNumber(event.target.value));
          }}
        />
      </div>
      <div className="pv-field">
        <label htmlFor={`${id}-price`} className="label">
          {t('form.fields.salePrice')}
        </label>
        <input
          id={`${id}-price`}
          type="number"
          step="0.01"
          min="0"
          className="pv-input"
          {...priceField}
          onChange={event => {
            onPriceChange(parseNumber(event.target.value));
            // Let the shared price synchronizer inspect the previous product
            // value before react-hook-form stores the new input. This keeps a
            // template-linked base-unit price aligned while preserving an
            // assignment the operator already priced independently.
            priceField.onChange(event);
          }}
        />
      </div>
    </fieldset>
  );
}
