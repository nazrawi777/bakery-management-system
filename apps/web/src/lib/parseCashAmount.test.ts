import { describe, expect, it } from 'vitest';
import { parseCashAmount } from './parseCashAmount';

describe('parseCashAmount', () => {
  it.each([
    ['5650', 5650],
    ['5,650', 5650],
    ['5650.50', 5650.5],
    ['ብር 5,650', 5650],
    ['1,234,567.89', 1_234_567.89],
  ])('parses %s as %s', (input, expected) => {
    expect(parseCashAmount(input)).toEqual({ ok: true, value: expected });
  });

  it.each([
    ['', 'required'],
    ['5,65', 'invalid'],
    ['5,650.500', 'invalid'],
    ['1 000', 'invalid'],
    ['ብር -5,650', 'negative'],
    ['-1', 'negative'],
  ] as const)('rejects unclear or negative amount %j', (input, reason) => {
    expect(parseCashAmount(input)).toEqual({ ok: false, reason });
  });
});
