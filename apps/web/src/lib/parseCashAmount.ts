export type CashAmountParseResult =
  { ok: true; value: number } | { ok: false; reason: 'required' | 'invalid' | 'negative' };

/** Parse the register's human-entered money fields without changing other numeric inputs. */
export function parseCashAmount(input: string): CashAmountParseResult {
  const value = input.trim();
  if (!value) return { ok: false, reason: 'required' };

  const withoutCurrency = value.replace(/^ብር\s*/u, '');
  if (/^-/.test(withoutCurrency)) return { ok: false, reason: 'negative' };
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(withoutCurrency)) {
    return { ok: false, reason: 'invalid' };
  }

  const amount = Number(withoutCurrency.replaceAll(',', ''));
  return Number.isFinite(amount) ? { ok: true, value: amount } : { ok: false, reason: 'invalid' };
}
