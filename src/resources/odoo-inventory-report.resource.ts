import { openmrsFetch } from '@openmrs/esm-framework';
import { buildEtlUrl } from '../utils/get-base-url';

/**
 * Stock figures for the FCDRR / logistics reports come from Odoo, proxied by
 * etl-rest-server at `/etl/odoo/inventory/reports/<slug>`. Every slug answers
 * with the same envelope: the facility (Odoo company) and one line per
 * commodity, keyed by a stable `code` (a KHIS data element id for MOH 643B, an
 * antigen code for MOH 710). Names and section labels are free text and can
 * carry stray tabs, so callers match on `code` only.
 */
export type OdooInventoryReportSlug = 'moh643b' | 'moh710-logistics';

/** Odoo sends "-" when a commodity has no product mapped, numbers otherwise. */
export type OdooQty = number | string | null | undefined;

export interface OdooInventoryCompany {
  id: number;
  external_id: string;
  name: string;
  mfl_code?: string | null;
}

export interface OdooInventoryLine {
  is_section: boolean;
  code: string;
  name: string;
  section?: string;
  sequence?: number;
  mapped: boolean;
  extras: Record<string, unknown>;
  beginning_balance: OdooQty;
  quantity_received: OdooQty;
  total_quantity_issued: OdooQty;
  losses: OdooQty;
  positive_adjustments: OdooQty;
  negative_adjustments: OdooQty;
  physical_count: OdooQty;
  near_expiry_quantity: OdooQty;
  earliest_expiry: OdooQty;
  days_out_of_stock: OdooQty;
}

export interface OdooInventoryReport {
  report: string;
  title: string;
  company: OdooInventoryCompany | null;
  date_from: string;
  date_to: string;
  lines: Array<OdooInventoryLine>;
}

export interface OdooInventoryReportParams {
  /** The OpenMRS location UUID; Odoo keys its companies by it. */
  companyExternalId: string;
  dateFrom: string;
  dateTo: string;
}

export async function getOdooInventoryReport(
  slug: OdooInventoryReportSlug,
  params: OdooInventoryReportParams,
): Promise<OdooInventoryReport> {
  // Served at <etlBaseUrl>/odoo/inventory/reports/<slug>, beside the report
  // routes (e.g. <etlBaseUrl>/moh-643-report); the gateway maps both.
  const url = await buildEtlUrl(`odoo/inventory/reports/${slug}`, {
    company_external_id: params.companyExternalId,
    date_from: params.dateFrom,
    date_to: params.dateTo,
  });

  const response = await openmrsFetch(url, { credentials: 'include' });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to fetch Odoo ${slug} stock: ${response.status} - ${errorText}`);
  }

  return response.json();
}

/**
 * A quantity as a number, or null when Odoo has none: "-" (no product
 * mapped), null, blank or anything non-numeric. A real 0 stays 0, so an empty
 * shelf is told apart from an unmapped commodity.
 */
export function toQty(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed === '-') {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Commodity lines keyed by `code`, section headings dropped. */
export function indexLinesByCode(report: OdooInventoryReport | null | undefined): Record<string, OdooInventoryLine> {
  const index: Record<string, OdooInventoryLine> = {};
  for (const line of report?.lines ?? []) {
    if (!line || line.is_section || !line.code) {
      continue;
    }
    index[line.code.trim()] = line;
  }
  return index;
}
