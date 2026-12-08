jest.mock('../../utils/get-base-url', () => ({ buildEtlUrl: jest.fn() }));

import { computeDoseBalance, LOGISTICS_ANTIGENS, sumAdministered } from './moh-710-logistics';

const line = (extras: Record<string, unknown>) =>
  ({ code: 'BCG', name: 'BCG', is_section: false, mapped: true, extras }) as any;

describe('computeDoseBalance (KHIS formulas)', () => {
  it('derives stocked, used, wasted and wastage rate', () => {
    const balance = computeDoseBalance(line({ beginning: 100, received: 50, remaining: 30 }), 100);

    expect(balance.stocked).toBe(150); // A + B
    expect(balance.used).toBe(120); // C - D
    expect(balance.wasted).toBe(20); // used - administered
    expect(balance.wastageRate).toBe(16.7); // 20 / 120
  });

  it('leaves the wastage rate blank when nothing was used', () => {
    const balance = computeDoseBalance(line({ beginning: 10, received: 0, remaining: 10 }), 0);

    expect(balance.used).toBe(0);
    expect(balance.wasted).toBe(0);
    expect(balance.wastageRate).toBeNull();
  });

  it('reads an unmapped product as blank, not zero', () => {
    const balance = computeDoseBalance(line({ beginning: '-', received: '-', remaining: '-' }), 5);

    expect(balance).toMatchObject({ beginning: null, stocked: null, used: null, wasted: null, wastageRate: null });
  });

  it('reads a missing Odoo line as blank', () => {
    expect(computeDoseBalance(undefined, 5).used).toBeNull();
  });

  it('stops at used when doses administered are unknown', () => {
    const balance = computeDoseBalance(line({ beginning: 20, received: 0, remaining: 5 }), null);

    expect(balance.used).toBe(15);
    expect(balance.wasted).toBeNull();
    expect(balance.wastageRate).toBeNull();
  });
});

describe('sumAdministered', () => {
  it('sums the antigen indicators that came back', () => {
    expect(sumAdministered({ a: 3, b: '4', c: null }, ['a', 'b', 'c'])).toBe(7);
  });

  it('is null when none of them came back', () => {
    expect(sumAdministered({}, ['a'])).toBeNull();
    expect(sumAdministered(undefined, ['a'])).toBeNull();
    expect(sumAdministered({ a: 1 }, undefined)).toBeNull();
  });

  it('counts every BCG dose given, under and over one year', () => {
    const bcg = LOGISTICS_ANTIGENS.find((antigen) => antigen.code === 'BCG');
    const etl = { bcg_vaccine_age_less_than_1yr: 8, bcg_vaccine_age_greater_than_1yr: 2 };

    expect(sumAdministered(etl, bcg?.administeredKeys)).toBe(10);
  });
});
