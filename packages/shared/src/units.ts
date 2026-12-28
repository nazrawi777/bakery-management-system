/** Physical dimensions shared by DB schema, services, and renderer forms. */
export const UNIT_DIMENSIONS = [
  'count',
  'mass',
  'volume',
  'length',
  'area',
  'time',
  'other',
] as const;

export type UnitDimension = (typeof UNIT_DIMENSIONS)[number];

/** Core bakery units required by Feature 25. */
export const BAKERY_UNIT_CODES = ['bag', 'kg', 'g', 'litre', 'ml', 'piece'] as const;
export type BakeryUnitCode = (typeof BAKERY_UNIT_CODES)[number];

/** Canonical storage base units per physical dimension. */
export const BASE_UNIT_BY_DIMENSION = {
  mass: 'g',
  volume: 'ml',
  count: 'piece',
} as const;
export type CanonicalBaseUnit = (typeof BASE_UNIT_BY_DIMENSION)[keyof typeof BASE_UNIT_BY_DIMENSION];

export type UnitConversionErrorCode =
  | 'INVALID_QUANTITY'
  | 'UNKNOWN_UNIT'
  | 'MISSING_PACKAGE_SIZE'
  | 'INVALID_PACKAGE_SIZE'
  | 'CROSS_DIMENSION_REQUIRES_APPROVED_DENSITY'
  | 'INVALID_DENSITY';

export class UnitConversionError extends Error {
  readonly code: UnitConversionErrorCode;
  readonly details?: Record<string, unknown> | undefined;

  constructor(code: UnitConversionErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'UnitConversionError';
    this.code = code;
    this.details = details;
  }
}

export interface NormalizedUnit {
  code: BakeryUnitCode;
  dimension: 'mass' | 'volume' | 'count' | 'package';
  baseUnit: CanonicalBaseUnit | null;
  /** Exact multiplier from this unit into its dimension's canonical base unit. */
  toBaseFactor: string | null;
}

const UNIT_ALIAS_MAP: Record<string, NormalizedUnit> = {
  // mass -> base: g
  g: { code: 'g', dimension: 'mass', baseUnit: 'g', toBaseFactor: '1' },
  gr: { code: 'g', dimension: 'mass', baseUnit: 'g', toBaseFactor: '1' },
  gm: { code: 'g', dimension: 'mass', baseUnit: 'g', toBaseFactor: '1' },
  grm: { code: 'g', dimension: 'mass', baseUnit: 'g', toBaseFactor: '1' },
  gram: { code: 'g', dimension: 'mass', baseUnit: 'g', toBaseFactor: '1' },
  grams: { code: 'g', dimension: 'mass', baseUnit: 'g', toBaseFactor: '1' },
  gramo: { code: 'g', dimension: 'mass', baseUnit: 'g', toBaseFactor: '1' },
  kg: { code: 'kg', dimension: 'mass', baseUnit: 'g', toBaseFactor: '1000' },
  kgs: { code: 'kg', dimension: 'mass', baseUnit: 'g', toBaseFactor: '1000' },
  kgm: { code: 'kg', dimension: 'mass', baseUnit: 'g', toBaseFactor: '1000' },
  kilo: { code: 'kg', dimension: 'mass', baseUnit: 'g', toBaseFactor: '1000' },
  kilogram: { code: 'kg', dimension: 'mass', baseUnit: 'g', toBaseFactor: '1000' },
  kilograms: { code: 'kg', dimension: 'mass', baseUnit: 'g', toBaseFactor: '1000' },
  kilogramo: { code: 'kg', dimension: 'mass', baseUnit: 'g', toBaseFactor: '1000' },

  // volume -> base: ml
  ml: { code: 'ml', dimension: 'volume', baseUnit: 'ml', toBaseFactor: '1' },
  mll: { code: 'ml', dimension: 'volume', baseUnit: 'ml', toBaseFactor: '1' },
  mlt: { code: 'ml', dimension: 'volume', baseUnit: 'ml', toBaseFactor: '1' },
  millilitre: { code: 'ml', dimension: 'volume', baseUnit: 'ml', toBaseFactor: '1' },
  milliliter: { code: 'ml', dimension: 'volume', baseUnit: 'ml', toBaseFactor: '1' },
  l: { code: 'litre', dimension: 'volume', baseUnit: 'ml', toBaseFactor: '1000' },
  lt: { code: 'litre', dimension: 'volume', baseUnit: 'ml', toBaseFactor: '1000' },
  ltr: { code: 'litre', dimension: 'volume', baseUnit: 'ml', toBaseFactor: '1000' },
  litre: { code: 'litre', dimension: 'volume', baseUnit: 'ml', toBaseFactor: '1000' },
  litres: { code: 'litre', dimension: 'volume', baseUnit: 'ml', toBaseFactor: '1000' },
  liter: { code: 'litre', dimension: 'volume', baseUnit: 'ml', toBaseFactor: '1000' },
  liters: { code: 'litre', dimension: 'volume', baseUnit: 'ml', toBaseFactor: '1000' },
  litro: { code: 'litre', dimension: 'volume', baseUnit: 'ml', toBaseFactor: '1000' },

  // count -> base: piece
  piece: { code: 'piece', dimension: 'count', baseUnit: 'piece', toBaseFactor: '1' },
  pieces: { code: 'piece', dimension: 'count', baseUnit: 'piece', toBaseFactor: '1' },
  pc: { code: 'piece', dimension: 'count', baseUnit: 'piece', toBaseFactor: '1' },
  pcs: { code: 'piece', dimension: 'count', baseUnit: 'piece', toBaseFactor: '1' },
  ea: { code: 'piece', dimension: 'count', baseUnit: 'piece', toBaseFactor: '1' },
  un: { code: 'piece', dimension: 'count', baseUnit: 'piece', toBaseFactor: '1' },
  und: { code: 'piece', dimension: 'count', baseUnit: 'piece', toBaseFactor: '1' },
  unit: { code: 'piece', dimension: 'count', baseUnit: 'piece', toBaseFactor: '1' },
  unidad: { code: 'piece', dimension: 'count', baseUnit: 'piece', toBaseFactor: '1' },
  pza: { code: 'piece', dimension: 'count', baseUnit: 'piece', toBaseFactor: '1' },
  pieza: { code: 'piece', dimension: 'count', baseUnit: 'piece', toBaseFactor: '1' },

  // package -> requires item+supplier packageSize & packageUnit
  bag: { code: 'bag', dimension: 'package', baseUnit: null, toBaseFactor: null },
  bags: { code: 'bag', dimension: 'package', baseUnit: null, toBaseFactor: null },
  sack: { code: 'bag', dimension: 'package', baseUnit: null, toBaseFactor: null },
  bulto: { code: 'bag', dimension: 'package', baseUnit: null, toBaseFactor: null },
};

export function normalizeBakeryUnit(unit: string): NormalizedUnit | null {
  const key = unit.trim().toLowerCase();
  return UNIT_ALIAS_MAP[key] ?? null;
}

// ---------- Exact BigInt-backed decimal arithmetic (scale 10^9) ----------

const DECIMAL_SCALE_DIGITS = 9;
const DECIMAL_SCALE = 10n ** BigInt(DECIMAL_SCALE_DIGITS);

function parseScaledDecimal(input: string | number): bigint {
  const raw = typeof input === 'number' ? String(input) : input.trim();
  if (!raw || raw === 'NaN' || raw === 'Infinity' || raw === '-Infinity') {
    throw new UnitConversionError('INVALID_QUANTITY', `Invalid decimal value: ${raw}`);
  }
  const match = /^([+-]?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(raw);
  if (!match) {
    throw new UnitConversionError('INVALID_QUANTITY', `Invalid decimal value: ${raw}`);
  }
  const [, sign, intPart, fracPart = '', expPart] = match;
  let exponent = expPart ? Number.parseInt(expPart, 10) : 0;
  let digits = `${intPart}${fracPart}`;
  let decimalPlaces = fracPart.length - exponent;
  if (decimalPlaces < 0) {
    digits += '0'.repeat(-decimalPlaces);
    decimalPlaces = 0;
  }
  let scaled = BigInt(digits) * DECIMAL_SCALE;
  if (decimalPlaces > 0) {
    const divisor = 10n ** BigInt(decimalPlaces);
    const half = divisor / 2n;
    scaled = (scaled + half) / divisor;
  }
  return sign === '-' ? -scaled : scaled;
}

function formatScaledDecimal(scaled: bigint, maxFractionDigits = 6): string {
  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  // Round to maxFractionDigits before formatting.
  const dropDigits = DECIMAL_SCALE_DIGITS - maxFractionDigits;
  let rounded = abs;
  if (dropDigits > 0) {
    const factor = 10n ** BigInt(dropDigits);
    rounded = ((abs + factor / 2n) / factor) * factor;
  }
  const intPart = rounded / DECIMAL_SCALE;
  const fracPart = (rounded % DECIMAL_SCALE).toString().padStart(DECIMAL_SCALE_DIGITS, '0');
  const trimmedFrac = fracPart.replace(/0+$/, '');
  const prefix = negative && (intPart > 0n || trimmedFrac.length > 0) ? '-' : '';
  return trimmedFrac.length > 0 ? `${prefix}${intPart}.${trimmedFrac}` : `${prefix}${intPart}`;
}

export function decimalMultiply(a: string | number, b: string | number, precision = 6): number {
  const sa = parseScaledDecimal(a);
  const sb = parseScaledDecimal(b);
  const product = (sa * sb + (sa * sb >= 0n ? DECIMAL_SCALE / 2n : -(DECIMAL_SCALE / 2n))) / DECIMAL_SCALE;
  return Number(formatScaledDecimal(product, precision));
}

export function decimalDivide(a: string | number, b: string | number, precision = 6): number {
  const sa = parseScaledDecimal(a);
  const sb = parseScaledDecimal(b);
  if (sb === 0n) {
    throw new UnitConversionError('INVALID_DENSITY', 'Cannot divide by zero during unit conversion');
  }
  const num = sa * DECIMAL_SCALE;
  const quotient = (num + (num >= 0n ? sb / 2n : -(sb / 2n))) / sb;
  return Number(formatScaledDecimal(quotient, precision));
}

export interface ConvertUnitOptions {
  /** Per-item / per-supplier package size (e.g. 50 for a 50 kg bag). */
  packageSize?: number | string | null;
  /** Unit of the package size (e.g. 'kg', 'g', 'litre', 'ml', 'piece'). */
  packageUnit?: string | null;
  /** Approved density in grams per millilitre (required for mass <-> volume). */
  densityGramsPerMl?: number | string | null;
  /** Density must be explicitly approved by the owner before cross-dimension conversion is allowed. */
  densityApproved?: boolean;
  /** Decimal places kept in the converted output (default 6). */
  decimalPrecision?: number;
}

export interface UnitConversionSnapshot {
  enteredQuantity: number;
  enteredUnit: BakeryUnitCode;
  baseQuantity: number;
  baseUnit: CanonicalBaseUnit;
  factorUsed: number;
  packageSizeUsed: number | null;
  packageUnitUsed: BakeryUnitCode | null;
  densityGramsPerMlUsed: number | null;
  decimalPrecision: number;
}

/**
 * Convert a quantity into a target unit (or canonical base unit when omitted).
 * Uses BigInt-scaled decimal arithmetic and rejects mass<->volume conversions
 * without an explicitly approved density.
 */
export function convertBakeryQuantity(
  quantity: number | string,
  fromUnit: string,
  targetUnit?: string | null,
  options: ConvertUnitOptions = {}
): UnitConversionSnapshot {
  const precision = options.decimalPrecision ?? 6;
  const enteredQuantity = Number(formatScaledDecimal(parseScaledDecimal(quantity), precision));
  if (!Number.isFinite(enteredQuantity) || enteredQuantity < 0) {
    throw new UnitConversionError('INVALID_QUANTITY', 'Quantity must be a non-negative finite number', {
      quantity,
    });
  }

  const from = normalizeBakeryUnit(fromUnit);
  if (!from) {
    throw new UnitConversionError('UNKNOWN_UNIT', `Unsupported unit: ${fromUnit}`, { fromUnit });
  }

  let effectiveFrom = from;
  let scaledFactor = from.toBaseFactor ? parseScaledDecimal(from.toBaseFactor) : 0n;
  let packageSizeUsed: number | null = null;
  let packageUnitUsed: BakeryUnitCode | null = null;

  if (from.dimension === 'package') {
    if (options.packageSize == null || options.packageUnit == null) {
      throw new UnitConversionError(
        'MISSING_PACKAGE_SIZE',
        `Unit "${fromUnit}" requires a configured package size and unit for this item and supplier`,
        { fromUnit }
      );
    }
    const pkgScaled = parseScaledDecimal(options.packageSize);
    if (pkgScaled <= 0n) {
      throw new UnitConversionError('INVALID_PACKAGE_SIZE', 'Package size must be greater than zero', {
        packageSize: options.packageSize,
      });
    }
    const pkgUnit = normalizeBakeryUnit(options.packageUnit);
    if (!pkgUnit || pkgUnit.dimension === 'package' || !pkgUnit.toBaseFactor) {
      throw new UnitConversionError(
        'INVALID_PACKAGE_SIZE',
        `Unsupported package unit: ${options.packageUnit}`,
        { packageUnit: options.packageUnit }
      );
    }
    effectiveFrom = pkgUnit;
    const pkgUnitFactor = parseScaledDecimal(pkgUnit.toBaseFactor);
    scaledFactor = (pkgScaled * pkgUnitFactor) / DECIMAL_SCALE;
    packageSizeUsed = Number(formatScaledDecimal(pkgScaled, precision));
    packageUnitUsed = pkgUnit.code;
  }

  const sourceBaseUnit = effectiveFrom.baseUnit!;
  const to = targetUnit ? normalizeBakeryUnit(targetUnit) : null;
  if (targetUnit && (!to || to.dimension === 'package')) {
    throw new UnitConversionError('UNKNOWN_UNIT', `Unsupported target unit: ${targetUnit}`, {
      targetUnit,
    });
  }

  let resolvedTargetUnit: CanonicalBaseUnit = sourceBaseUnit;
  let densityUsed: number | null = null;

  if (to) {
    if (to.dimension !== effectiveFrom.dimension) {
      const canUseDensity =
        (effectiveFrom.dimension === 'mass' && to.dimension === 'volume') ||
        (effectiveFrom.dimension === 'volume' && to.dimension === 'mass');
      if (!canUseDensity || !options.densityApproved || options.densityGramsPerMl == null) {
        throw new UnitConversionError(
          'CROSS_DIMENSION_REQUIRES_APPROVED_DENSITY',
          `Cannot convert ${fromUnit} to ${targetUnit} without an approved density`,
          { fromUnit, targetUnit }
        );
      }
      const densityScaled = parseScaledDecimal(options.densityGramsPerMl);
      if (densityScaled <= 0n) {
        throw new UnitConversionError('INVALID_DENSITY', 'Density (g/ml) must be greater than zero', {
          densityGramsPerMl: options.densityGramsPerMl,
        });
      }
      // mass (g) -> volume (ml): divide by density (g/ml)
      // volume (ml) -> mass (g): multiply by density (g/ml)
      if (effectiveFrom.dimension === 'mass') {
        scaledFactor = (scaledFactor * DECIMAL_SCALE) / densityScaled;
      } else {
        scaledFactor = (scaledFactor * densityScaled) / DECIMAL_SCALE;
      }
      const toFactor = parseScaledDecimal(to.toBaseFactor!);
      scaledFactor = (scaledFactor * DECIMAL_SCALE) / toFactor;
      densityUsed = Number(formatScaledDecimal(densityScaled, precision));
      resolvedTargetUnit = to.baseUnit!;
    } else {
      const toFactor = parseScaledDecimal(to.toBaseFactor!);
      scaledFactor = (scaledFactor * DECIMAL_SCALE) / toFactor;
      resolvedTargetUnit = to.baseUnit!;
    }
  }

  const qtyScaled = parseScaledDecimal(quantity);
  const convertedScaled =
    (qtyScaled * scaledFactor + (qtyScaled * scaledFactor >= 0n ? DECIMAL_SCALE / 2n : -(DECIMAL_SCALE / 2n))) /
    DECIMAL_SCALE;

  return {
    enteredQuantity,
    enteredUnit: from.code,
    baseQuantity: Number(formatScaledDecimal(convertedScaled, precision)),
    baseUnit: resolvedTargetUnit,
    factorUsed: Number(formatScaledDecimal(scaledFactor, precision)),
    packageSizeUsed,
    packageUnitUsed,
    densityGramsPerMlUsed: densityUsed,
    decimalPrecision: precision,
  };
}
