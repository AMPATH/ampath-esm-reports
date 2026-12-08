jest.mock('../utils/get-base-url', () => ({ buildEtlUrl: jest.fn() }));

import { indexLinesByCode, toQty, type OdooInventoryReport } from './odoo-inventory-report.resource';

describe('toQty', () => {
  it('keeps numbers, including zero', () => {
    expect(toQty(0)).toBe(0);
    expect(toQty(12.5)).toBe(12.5);
  });

  it('parses numeric strings', () => {
    expect(toQty('40')).toBe(40);
    expect(toQty(' 3 ')).toBe(3);
  });

  it('treats unmapped and missing values as null', () => {
    expect(toQty('-')).toBeNull();
    expect(toQty('')).toBeNull();
    expect(toQty(null)).toBeNull();
    expect(toQty(undefined)).toBeNull();
    expect(toQty('n/a')).toBeNull();
    expect(toQty(Number.NaN)).toBeNull();
  });
});

describe('indexLinesByCode', () => {
  const line = (code: string, isSection = false) =>
    ({ code, name: code, is_section: isSection, mapped: false, extras: {} }) as any;

  it('keys commodity lines by code and drops sections', () => {
    const report = {
      lines: [line('Rapid Test Kits\t\t\t', true), line('YOEPZvsPFPY'), line(' NGzQCnV1mAG ')],
    } as OdooInventoryReport;

    const index = indexLinesByCode(report);

    expect(Object.keys(index).sort()).toEqual(['NGzQCnV1mAG', 'YOEPZvsPFPY']);
  });

  it('copes with a missing report', () => {
    expect(indexLinesByCode(null)).toEqual({});
    expect(indexLinesByCode({ lines: undefined } as any)).toEqual({});
  });
});
