import { describe, expect, it } from 'vitest';
import {
  UnitConversionError,
  convertBakeryQuantity,
  decimalDivide,
  decimalMultiply,
  normalizeBakeryUnit,
} from './units.js';

describe('bakery unit conversion (Feature 25)', () => {
  it('normalizes core bakery units and common aliases', () => {
    expect(normalizeBakeryUnit('bag')?.code).toBe('bag');
    expect(normalizeBakeryUnit('KG')?.code).toBe('kg');
    expect(normalizeBakeryUnit('g')?.code).toBe('g');
    expect(normalizeBakeryUnit('litre')?.code).toBe('litre');
    expect(normalizeBakeryUnit('L')?.code).toBe('litre');
    expect(normalizeBakeryUnit('ml')?.code).toBe('ml');
    expect(normalizeBakeryUnit('piece')?.code).toBe('piece');
    expect(normalizeBakeryUnit('pcs')?.code).toBe('piece');
    expect(normalizeBakeryUnit('unknown-unit')).toBeNull();
  });

  it('converts 10 bags of 50 kg into 500,000 g (base unit) and 500 kg', () => {
    const inBase = convertBakeryQuantity(10, 'bag', null, {
      packageSize: 50,
      packageUnit: 'kg',
    });
    expect(inBase).toMatchObject({
      enteredQuantity: 10,
      enteredUnit: 'bag',
      baseQuantity: 500000,
      baseUnit: 'g',
      packageSizeUsed: 50,
      packageUnitUsed: 'kg',
    });

    const inKg = convertBakeryQuantity(10, 'bag', 'kg', {
      packageSize: 50,
      packageUnit: 'kg',
    });
    expect(inKg).toMatchObject({
      enteredQuantity: 10,
      enteredUnit: 'bag',
      baseQuantity: 500,
      baseUnit: 'g',
    });
  });

  it('converts 500 g into 0.5 kg cleanly with decimal-safe math', () => {
    const result = convertBakeryQuantity(500, 'g', 'kg');
    expect(result.baseQuantity).toBe(0.5);
    expect(result.baseUnit).toBe('g');
    expect(decimalMultiply('0.1', '3')).toBe(0.3);
    expect(decimalDivide('1', '4')).toBe(0.25);
  });

  it('converts litres and ml within volume dimension', () => {
    expect(convertBakeryQuantity(2.5, 'litre', 'ml').baseQuantity).toBe(2500);
    expect(convertBakeryQuantity(250, 'ml', 'litre').baseQuantity).toBe(0.25);
  });

  it('rejects bag conversion when package size is missing or non-positive', () => {
    expect(() => convertBakeryQuantity(5, 'bag')).toThrow(UnitConversionError);
    expect(() =>
      convertBakeryQuantity(5, 'bag', null, { packageSize: 0, packageUnit: 'kg' })
    ).toThrow(UnitConversionError);
  });

  it('rejects kg-to-litre conversion without an approved density', () => {
    expect(() => convertBakeryQuantity(1, 'kg', 'litre')).toThrowError(
      /approved density/i
    );
    expect(() =>
      convertBakeryQuantity(1, 'kg', 'litre', {
        densityGramsPerMl: 0.92,
        densityApproved: false,
      })
    ).toThrowError(/approved density/i);
  });

  it('allows kg-to-litre conversion when owner-approved density is provided', () => {
    const result = convertBakeryQuantity(0.92, 'kg', 'litre', {
      densityGramsPerMl: 0.92,
      densityApproved: true,
    });
    expect(result.baseQuantity).toBe(1);
    expect(result.densityGramsPerMlUsed).toBe(0.92);
  });

  it('keeps historical conversion snapshots independent of later bag-size changes', () => {
    const oldReceipt = convertBakeryQuantity(4, 'bag', null, {
      packageSize: 50,
      packageUnit: 'kg',
    });
    const newReceipt = convertBakeryQuantity(4, 'bag', null, {
      packageSize: 25,
      packageUnit: 'kg',
    });
    expect(oldReceipt.baseQuantity).toBe(200000);
    expect(oldReceipt.packageSizeUsed).toBe(50);
    expect(newReceipt.baseQuantity).toBe(100000);
    expect(newReceipt.packageSizeUsed).toBe(25);
  });
});
