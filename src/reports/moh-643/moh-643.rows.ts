import type { OdooInventoryLine } from '../../resources/odoo-inventory-report.resource';

/**
 * Where a stock column's figure comes from:
 *  - `odoo`: the Odoo MOH 643B report, matched to the row by KHIS id;
 *  - `etl`: the ETL test counts, matched by slug, drilling down to patients;
 *  - `odoo-or-etl`: Odoo where the commodity is mapped to a product there,
 *    else the ETL count;
 *  - `none`: neither source records it yet, so it is left for the lab to fill.
 */
export type StockColumnSource =
  | { kind: 'odoo'; field: keyof OdooInventoryLine }
  | { kind: 'etl'; prefix: 'tests_' | 'qty_used_' }
  | { kind: 'odoo-or-etl'; field: keyof OdooInventoryLine; prefix: 'qty_used_' }
  | { kind: 'none' };

export interface StockColumn {
  key: string;
  label: string;
  source: StockColumnSource;
}

export const STOCK_COLUMNS: ReadonlyArray<StockColumn> = [
  { key: 'beginning', label: 'Beginning balance', source: { kind: 'odoo', field: 'beginning_balance' } },
  {
    key: 'received_kemsa',
    label: 'Received from central warehouse (e.g. KEMSA)',
    // Odoo does not split receipts by supplier; all of them are counted here
    source: { kind: 'odoo', field: 'quantity_received' },
  },
  { key: 'received_other', label: 'Received from other sources', source: { kind: 'none' } },
  {
    key: 'qty_used',
    label: 'Total quantity used',
    // Odoo's issued quantity is real usage; the ETL figure is the test count
    // (1 test = 1 unit), kept for commodities not yet mapped in Odoo
    source: { kind: 'odoo-or-etl', field: 'total_quantity_issued', prefix: 'qty_used_' },
  },
  { key: 'tests_done', label: 'Number of tests done', source: { kind: 'etl', prefix: 'tests_' } },
  { key: 'qaqc', label: 'QA/QC and repeats', source: { kind: 'none' } },
  { key: 'losses', label: 'Losses and wastage', source: { kind: 'odoo', field: 'losses' } },
  { key: 'adj_pos', label: 'Positive adjustment', source: { kind: 'odoo', field: 'positive_adjustments' } },
  { key: 'adj_neg', label: 'Negative adjustment', source: { kind: 'odoo', field: 'negative_adjustments' } },
  { key: 'physical', label: 'End of month physical stock count', source: { kind: 'odoo', field: 'physical_count' } },
  {
    key: 'expiring',
    label: 'Quantity expiring in less than 6 months',
    source: { kind: 'odoo', field: 'near_expiry_quantity' },
  },
  { key: 'stockout_days', label: 'Days out of stock this month', source: { kind: 'odoo', field: 'days_out_of_stock' } },
  { key: 'qty_requested', label: 'Quantity requested for re-supply', source: { kind: 'none' } },
];

/**
 * `khisId` is the KHIS (DHIS2) data element id; Odoo's MOH 643B report keys
 * its lines by it. `slug` names the ETL test-count indicators, where the ETL
 * counts that commodity. Order follows Odoo's `sequence`.
 */
export type Moh643Row =
  | { kind: 'section'; label: string }
  | { kind: 'note'; label: string }
  | { kind: 'item'; label: string; unit: string; khisId: string; slug?: string };

export const COMMODITY_ROWS: Moh643Row[] = [
  { kind: 'section', label: 'Rapid test kits' },
  { kind: 'item', label: 'Rapid HIV 1+2 Test 1', unit: 'Test', khisId: 'YOEPZvsPFPY', slug: 'hiv_rapid' },
  { kind: 'item', label: 'Rapid HIV 1+2 Test 2', unit: 'Test', khisId: 'NGzQCnV1mAG' },
  { kind: 'item', label: 'Rapid HIV 1+2 Test 3', unit: 'Test', khisId: 'gSdD0f5RQuw' },
  { kind: 'item', label: 'HIV / Syphilis duo kit', unit: 'Test', khisId: 'gopZzm5wXbm' },
  { kind: 'item', label: 'HIV self test kit, oral', unit: 'Test', khisId: 'CV6JI6YYxz6' },
  { kind: 'item', label: 'HIV self test kit, blood based', unit: 'Test', khisId: 'kArCsw9D6oR' },
  { kind: 'item', label: 'HIV recency testing', unit: 'Test', khisId: 'jIU8QnnExXQ' },
  { kind: 'item', label: 'Rapid HBV screening test', unit: 'Test', khisId: 'HOqXTEZHPQV', slug: 'hbv_rapid' },
  { kind: 'section', label: 'CD4 tests' },
  { kind: 'item', label: 'Partec CD3/CD4', unit: 'Test', khisId: 'synD6Gd8VBP', slug: 'cd4' },
  { kind: 'item', label: 'PIMA', unit: 'Test', khisId: 'gqT3Tr0wF3D' },
  { kind: 'item', label: 'CD4 RDT', unit: 'Test', khisId: 'Gblq3m8YPF5' },
  { kind: 'section', label: 'Viral load and EID testing' },
  { kind: 'item', label: 'KIT COBAS 6800/8800 HIV-1 Qualitative 192T CE-IVD', unit: 'Test', khisId: 'fKIbakM8H8d' },
  {
    kind: 'item',
    label: 'KIT COBAS 6800/8800 HIV-1 Quantitative 192T CE-IVD',
    unit: 'Test',
    khisId: 'U62SqZ3K6qM',
    slug: 'viral_load',
  },
  { kind: 'item', label: 'Aptima HIV-1 Quant Dx Assay / Panther Run Kit', unit: 'Test', khisId: 'DhM36JiSGtU' },
  { kind: 'item', label: 'ABBOTT Alinity RealTime HIV-1 Amplification kit', unit: 'Test', khisId: 'GnXvek1yMpB' },
  { kind: 'section', label: 'Viral load and EID point of care (PoC)' },
  { kind: 'item', label: 'GeneXpert Quantitative', unit: 'Test', khisId: 'MN2o9idZbSq' },
  { kind: 'item', label: 'mPima Quantitative', unit: 'Test', khisId: 'arJ5DedusdF' },
  { kind: 'item', label: 'GeneXpert Qualitative', unit: 'Test', khisId: 'Jn4zPb5Qqs5' },
  { kind: 'item', label: 'mPima Qualitative', unit: 'Test', khisId: 'tJlCU8iqORJ' },
  { kind: 'item', label: 'HBV Quantitative', unit: 'Test', khisId: 'Q47JLjjmoyh' },
  { kind: 'item', label: 'DBS Bundles', unit: 'Pieces', khisId: 'eTEGUNOJeFJ' },
  { kind: 'item', label: 'PPT', unit: 'Pieces', khisId: 'VUWQsiqJkBe' },
  { kind: 'section', label: 'Other HIV related tests' },
  { kind: 'item', label: 'HPV test', unit: 'Tests', khisId: 'mWKhMPZ6gDo' },
  { kind: 'item', label: 'CrAg test', unit: 'Tests', khisId: 'lVX8yRnXx0p', slug: 'crag' },
  { kind: 'item', label: 'DRT', unit: 'Tests', khisId: 'kjXXKefy8jo' },
  { kind: 'item', label: 'LF TB LAM', unit: 'Tests', khisId: 'NgLX7r6wjie' },
  { kind: 'section', label: 'Haematology' },
  { kind: 'note', label: 'Indicate the type of equipment in your facility (e.g. Celltac 6400, Coulter, Celltac 8222)' },
  { kind: 'item', label: 'Full haemogram', unit: 'Tests', khisId: 'dRztM2M6RvI', slug: 'fbc' },
  { kind: 'item', label: 'Haemoglobin', unit: 'Tests', khisId: 'x0XgSYFSNKG', slug: 'hb' },
  { kind: 'section', label: 'Biochemistry' },
  {
    kind: 'note',
    label:
      'Indicate the type of equipment in your facility (e.g. BTS 330/310/350, Unisysel, Humalyzer 2000/3000, C111 Cobas)',
  },
  { kind: 'item', label: 'Albumin', unit: 'Tests', khisId: 'IttxJJkoH0q', slug: 'albumin' },
  { kind: 'item', label: 'Alkaline phosphatase', unit: 'Tests', khisId: 'pnV0ZHeseHV', slug: 'alp' },
  { kind: 'item', label: 'ALT (SGPT)', unit: 'Tests', khisId: 'sHWJsWEXpwb', slug: 'alt' },
  { kind: 'item', label: 'AST (SGOT)', unit: 'Tests', khisId: 'zAzu52Yb7XS' },
  { kind: 'item', label: 'Creatinine', unit: 'Tests', khisId: 'FgwHRM2ZAoV', slug: 'creatinine' },
  { kind: 'item', label: 'Potassium', unit: 'Tests', khisId: 'UthKxFjZsX7', slug: 'potassium' },
  { kind: 'item', label: 'Sodium', unit: 'Tests', khisId: 'kaXBdnjEfod', slug: 'sodium' },
  { kind: 'item', label: 'Chloride', unit: 'Tests', khisId: 'pjrtC6DSN4L', slug: 'chloride' },
  { kind: 'item', label: 'Gamma GT', unit: 'Tests', khisId: 'sqfnbYehUAr', slug: 'ggt' },
  { kind: 'item', label: 'Glucose test strips', unit: 'Tests', khisId: 'lsuI5MouVJE', slug: 'glucose' },
  { kind: 'item', label: 'HDL Cholesterol', unit: 'Tests', khisId: 'ZsxGoUDcLcv', slug: 'hdl' },
  { kind: 'item', label: 'Pregnancy test strips', unit: 'Tests', khisId: 'zfJxPJzTrAU', slug: 'hcg' },
  { kind: 'item', label: 'Serum Amylase test kit', unit: 'Tests', khisId: 'ex1iV4NA3AK', slug: 'amylase' },
  { kind: 'item', label: 'Serum protein kit', unit: 'Tests', khisId: 'QQaiaPiUcM3', slug: 'protein' },
  { kind: 'item', label: 'Total Cholesterol', unit: 'Tests', khisId: 'T3jkyZffxXM', slug: 'cholesterol' },
  { kind: 'item', label: 'Triglycerides', unit: 'Tests', khisId: 'WjgE7BY4op9', slug: 'triglycerides' },
  { kind: 'item', label: 'Bilirubin', unit: 'Tests', khisId: 'u75UmdIBNrM', slug: 'bilirubin' },
  { kind: 'item', label: 'Urea', unit: 'Tests', khisId: 'BJeuQpwxauB', slug: 'urea' },
];
