import React, { useState } from 'react';
import { formatDate, useSession } from '@openmrs/esm-framework';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';

import { ReportFiltersComponent, type ReportPeriod, useRestorePeriod } from '../../common/report-filters';
import { showReportError, showReportWarning } from '../../common/report-error';
import { hasReportData, ReportPlaceholder } from '../../common/report-placeholder';
import { ReportSkeleton } from '../../common/report-skeleton';
import { ReportPage } from '../../common/report-page';
import { getMoh643 } from '../../resources/moh-643.resource';
import {
  getOdooInventoryReport,
  indexLinesByCode,
  toQty,
  type OdooInventoryCompany,
  type OdooInventoryLine,
} from '../../resources/odoo-inventory-report.resource';

import { COMMODITY_ROWS, STOCK_COLUMNS, type StockColumn } from './moh-643.rows';
import styles from './moh-643.scss';

interface ClickCellProps {
  value?: number | string | null;
  indicator?: string;
  label: string;
  onOpen: (indicator: string, label: string) => void;
}

const ClickCell: React.FC<ClickCellProps> = ({ value, indicator, label, onOpen }) => {
  if (!indicator) {
    return <td></td>;
  }

  return (
    <td className={styles.clickable} onClick={() => onOpen(indicator, label)}>
      {value ?? 0}
    </td>
  );
};

const StockCell: React.FC<{ value: number | null; title?: string }> = ({ value, title }) => (
  <td title={title}>{value ?? ''}</td>
);

const Moh643Component: React.FC = () => {
  const [moh643Data, setMoh643Data] = useState<Record<string, any>>({});
  const [stockLines, setStockLines] = useState<Record<string, OdooInventoryLine>>({});
  const [stockCompany, setStockCompany] = useState<OdooInventoryCompany | null>(null);
  const isReportGenerated = hasReportData(moh643Data) || hasReportData(stockLines);
  const [isLoading, setIsLoading] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const session = useSession();
  const locationUuids = session?.sessionLocation?.uuid;
  const facility = session?.sessionLocation?.display ?? '';
  const monthYear = startDate ? dayjs(startDate).format('MMMM YYYY') : '';
  const compiledBy = session?.user?.person?.display ?? session?.user?.display ?? '';
  const compiledOn = formatDate(new Date(), { mode: 'standard', time: false, noToday: true });

  const navigate = useNavigate();

  const fetchMoh643ReportData = async ({ startDate, endDate }: ReportPeriod) => {
    setIsLoading(true);
    setStartDate(startDate);
    setEndDate(endDate);

    /* Test counts come from the ETL, stock from Odoo. Either can fail on its
       own; the form shows whatever arrived rather than nothing. */
    const [etl, stock] = await Promise.allSettled([
      getMoh643({ locationUuids: locationUuids || '', startDate, endDate }),
      getOdooInventoryReport('moh643b', {
        companyExternalId: locationUuids || '',
        dateFrom: startDate,
        dateTo: endDate,
      }),
    ]);

    if (etl.status === 'fulfilled') {
      const rows = Array.isArray(etl.value?.result) ? etl.value.result : [];
      setMoh643Data(Object.assign({}, ...rows));
    } else {
      setMoh643Data({});
    }

    if (stock.status === 'fulfilled') {
      setStockLines(indexLinesByCode(stock.value));
      setStockCompany(stock.value?.company ?? null);
    } else {
      setStockLines({});
      setStockCompany(null);
    }

    if (etl.status === 'rejected' && stock.status === 'rejected') {
      showReportError('the MOH-643 report', etl.reason);
    } else if (etl.status === 'rejected') {
      showReportWarning('MOH-643 test counts unavailable', etl.reason);
    } else if (stock.status === 'rejected') {
      showReportWarning('MOH-643 stock figures unavailable from Odoo', stock.reason);
    }

    setIsLoading(false);
  };

  useRestorePeriod(fetchMoh643ReportData);

  const openRegister = (indicator: string, label: string) => {
    const params = new URLSearchParams({
      startDate,
      endDate,
      locationUuids: locationUuids || '',
      indicators: indicator,
      label,
      from: 'moh-643',
    });
    navigate(`/moh-643-register?${params.toString()}`);
  };

  const renderCell = (column: StockColumn, slug: string | undefined, rowLabel: string, stock?: OdooInventoryLine) => {
    const { source } = column;

    if (source.kind === 'none') {
      return <td key={column.key}></td>;
    }

    const odooValue = 'field' in source ? toQty(stock?.[source.field]) : null;

    if (source.kind === 'odoo' || (source.kind === 'odoo-or-etl' && odooValue !== null)) {
      const expiry = column.key === 'expiring' ? stock?.earliest_expiry : null;
      const title = typeof expiry === 'string' && expiry !== '-' ? `Earliest expiry: ${expiry}` : undefined;
      return <StockCell key={column.key} value={odooValue} title={title} />;
    }

    const indicator = slug ? `${source.prefix}${slug}` : undefined;
    return (
      <ClickCell
        key={column.key}
        value={indicator ? moh643Data[indicator] : null}
        indicator={indicator}
        label={`${rowLabel} — ${source.prefix === 'tests_' ? 'tests done' : 'quantity used'}`}
        onOpen={openRegister}
      />
    );
  };

  return (
    <>
      <ReportFiltersComponent
        reportName="MOH-643 Report"
        mode="monthly"
        onGenerate={fetchMoh643ReportData}
        isLoading={isLoading}
        isReportGenerated={isReportGenerated}
        generatedPeriod={{ startDate, endDate }}
      />
      {isLoading && <ReportSkeleton />}
      {!isLoading && !isReportGenerated && <ReportPlaceholder reportName="MOH-643" />}
      {!isLoading && isReportGenerated && (
        <ReportPage>
          <div className={styles.headerContainer}>
            <div className={styles.mainTitleBox}>
              <h2 className={styles.mainTitle}>Ministry of Health</h2>
              <h3 className={styles.subTitle}>Laboratory Commodities: Monthly Summary Form (MOH 643)</h3>
            </div>
          </div>

          <table className={styles.topMeta}>
            <tbody>
              <tr>
                <td>
                  Name of the facility: <strong>{facility}</strong>
                </td>
                <td>
                  MFL code: <strong>{stockCompany?.mfl_code ?? ''}</strong>
                </td>
                <td>
                  County: <strong></strong>
                </td>
                <td>
                  Sub County: <strong></strong>
                </td>
                <td>
                  Month/Year: <strong>{monthYear}</strong>
                </td>
              </tr>
            </tbody>
          </table>

          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.sectionHeader} colSpan={STOCK_COLUMNS.length + 2}>
                  Laboratory commodities
                </th>
              </tr>
              <tr>
                <th>Commodity</th>
                <th>Unit pack size</th>
                {STOCK_COLUMNS.map((column) => (
                  <th key={column.key} className={styles.rotateUp}>
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMMODITY_ROWS.map((row, index) => {
                if (row.kind === 'section') {
                  return (
                    <tr key={`section-${row.label}`}>
                      <td className={styles.sectionHeader} colSpan={STOCK_COLUMNS.length + 2}>
                        {row.label}
                      </td>
                    </tr>
                  );
                }
                if (row.kind === 'note') {
                  return (
                    <tr key={`note-${index}`} className={styles.noteRow}>
                      <td colSpan={STOCK_COLUMNS.length + 2}>{row.label}</td>
                    </tr>
                  );
                }

                const stock = stockLines[row.khisId];

                return (
                  <tr key={row.label}>
                    <td className={styles.commodity}>{row.label}</td>
                    <td className={styles.unit}>{row.unit}</td>
                    {STOCK_COLUMNS.map((column) => renderCell(column, row.slug, row.label, stock))}
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className={styles.signOff}>
            <span>
              Compiled by: Name <span className={styles.line}>{compiledBy}</span>
            </span>
            <span>
              Signature <span className={styles.line}></span>
            </span>
            <span>
              Phone no <span className={styles.shortLine}></span>
            </span>
            <span>
              Date <span className={styles.shortLine}>{compiledOn}</span>
            </span>
          </div>
        </ReportPage>
      )}
    </>
  );
};

export default Moh643Component;
