import { toQty, type OdooInventoryLine } from '../../resources/odoo-inventory-report.resource';

/**
 * MOH 710 Section B, the logistics dose balance, fed from Odoo's
 * `moh710-logistics` report and matched on its antigen `code`.
 *
 * Derived figures follow the KHIS definitions:
 *   stocked = beginning + received                  (A + B = C)
 *   used    = stocked − remaining                   (C − D = E)
 *   wasted  = used − doses administered             (E − administered)
 *   wastage rate = wasted ÷ used × 100
 * Doses administered are the ETL Section A counts for that antigen.
 */
export interface LogisticsAntigen {
  /** Odoo line code; absent when Odoo has no line for the antigen yet. */
  code?: string;
  label: string;
  unit: 'doses' | 'caps';
  /** Show stocked / used / wasted / wastage rate for this antigen. */
  totals?: boolean;
  /** ETL Section A indicators that count this antigen's doses administered. */
  administeredKeys?: ReadonlyArray<string>;
}

const bothAges = (...stems: Array<string>) =>
  stems.flatMap((stem) => [`${stem}_age_less_than_1yr`, `${stem}_age_greater_than_1yr`]);

export const LOGISTICS_ANTIGENS: ReadonlyArray<LogisticsAntigen> = [
  { code: 'BCG', label: 'BCG', unit: 'doses', totals: true, administeredKeys: bothAges('bcg_vaccine') },
  {
    code: 'OPV',
    label: 'OPV',
    unit: 'doses',
    totals: true,
    administeredKeys: [
      'opv_birth_doses',
      'opv_vaccine_age_greater_than_1yr',
      ...bothAges('opv1_vaccine', 'opv2_vaccine', 'opv3_vaccine'),
    ],
  },
  {
    code: 'IPV',
    label: 'IPV',
    unit: 'doses',
    totals: true,
    administeredKeys: bothAges('ipv1_vaccine', 'ipv2_vaccine'),
  },
  {
    code: 'PENTA',
    label: 'DPT+HIB+HEP B',
    unit: 'doses',
    totals: true,
    administeredKeys: bothAges('dpt_hep_vaccine1', 'dpt_hep_vaccine2', 'dpt_hep_vaccine3'),
  },
  {
    code: 'PCV',
    label: 'Pneumococcal',
    unit: 'doses',
    totals: true,
    administeredKeys: bothAges('pneumococal_vaccine1', 'pneumococal_vaccine2', 'pneumococal_vaccine3'),
  },
  { code: 'ROTA', label: 'Rotavirus', unit: 'doses' },
  { code: 'MEASLES', label: 'Measles', unit: 'doses' },
  // Odoo has no TCV line yet: stock stays blank until one is added there
  {
    label: 'TCV',
    unit: 'doses',
    totals: true,
    administeredKeys: bothAges('typhoid_conjugate_vaccine'),
  },
  { code: 'YF', label: 'Yellow Fever', unit: 'doses' },
  { code: 'TT', label: 'Tetanus Toxoid', unit: 'doses' },
  { code: 'VITA100', label: 'Vitamin A 100,000 IU', unit: 'caps' },
  { code: 'VITA200', label: 'Vitamin A 200,000 IU', unit: 'caps' },
];

export const HPV_CODE = 'HPV';

export interface DoseBalance {
  beginning: number | null;
  received: number | null;
  remaining: number | null;
  stocked: number | null;
  used: number | null;
  administered: number | null;
  wasted: number | null;
  /** Percentage, one decimal place. */
  wastageRate: number | null;
}

const add = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b);
const subtract = (a: number | null, b: number | null) => (a === null || b === null ? null : a - b);

/**
 * Sums the given ETL indicators. Null when none of them came back, so a
 * missing ETL result is not mistaken for zero doses given.
 */
export function sumAdministered(
  etlData: Record<string, unknown> | null | undefined,
  keys: ReadonlyArray<string> | undefined,
): number | null {
  if (!etlData || !keys?.length) {
    return null;
  }
  let total = 0;
  let found = false;
  for (const key of keys) {
    const value = toQty(etlData[key]);
    if (value !== null) {
      total += value;
      found = true;
    }
  }
  return found ? total : null;
}

/**
 * The dose balance for one antigen. Any figure whose inputs are missing (no
 * Odoo line, product not mapped, no ETL count) is null rather than 0, so an
 * unmapped vaccine reads blank instead of a misleading 0% wastage.
 */
export function computeDoseBalance(line: OdooInventoryLine | undefined, administered: number | null): DoseBalance {
  // MOH 710 lines carry their figures in `extras`; `remaining` only lives there
  const extras = line?.extras ?? {};
  const beginning = toQty(extras.beginning ?? line?.beginning_balance);
  const received = toQty(extras.received ?? line?.quantity_received);
  const remaining = toQty(extras.remaining ?? line?.physical_count);

  const stocked = add(beginning, received);
  const used = subtract(stocked, remaining);
  const wasted = subtract(used, administered);
  const wastageRate = used === null || wasted === null || used === 0 ? null : Math.round((wasted / used) * 1000) / 10;

  return { beginning, received, remaining, stocked, used, administered, wasted, wastageRate };
}
