import React from 'react';
import { Breadcrumb, BreadcrumbItem, Button, Layer, Pagination, ProgressBar } from '@carbon/react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Document, Download, Location } from '@carbon/react/icons';
import { formatDate } from '@openmrs/esm-framework';

import { formatIndicatorName } from '../../utils/format-indicator';
import { showReportError } from '../report-error';
import { columnsToCsv, downloadCsv, rowsToCsv } from './rows-to-csv';
import { type RegisterColumn } from './register-columns';
import { REPORT_PARENTS } from './report-parents';

import { RegisterSkeleton } from '../report-skeleton';
import { FacilityClinics } from '../report-header';
import styles from './register-layout.scss';

interface RegisterLayoutProps {
  /** The report this register was opened from, e.g. `MOH-731 Report` */
  parentLabel: string;
  /** Route back to that report, e.g. `/moh-731` */
  parentPath?: string;
  /** Hides this breadcrumb when the surrounding page already renders one */
  hideBreadcrumb?: boolean;
  /**
   * Returns to the report in place, for a register that is a view on the
   * report's own route rather than a route of its own.
   *
   * MOH-740 toggles its registers in place, so there is nowhere to navigate:
   * a breadcrumb would link the page to itself. Given this, the trail is
   * replaced by a button that puts the report back.
   */
  onBack?: () => void;
  /** Register name, e.g. `HIV Care Treatment Daily Activity Register MOH 366` */
  title: string;
  /**
   * The page heading, when the register can name the figure itself. Without
   * it the heading is built from the link's `label` and `gender`.
   */
  heading?: string;
  /** The location the register was generated for, shown beside the period */
  location?: string;
  /**
   * The clinics `location` takes in, when it is a whole facility (e.g. MTRH's
   * modules, MCH, HTS…): listed under a "N clinics" button beside its name
   */
  locationClinics?: string[];
  isLoading: boolean;
  /**
   * How far a list fetched in batches has loaded: the rows so far and, when
   * known, how many there are. Shown as a progress bar while loading.
   */
  loadProgress?: { loaded: number; expected?: number };
  /** `true` once loaded with nothing to show */
  isEmpty: boolean;
  /** Paging state from `usePatientList` */
  page?: number;
  pageSize?: number;
  total?: number;
  /** `false` when the total is a lower bound the endpoint did not confirm */
  isTotalExact?: boolean;
  onPageChange?: (change: { page: number; pageSize: number }) => void;
  /** Every row across every page, used to build the export */
  fetchAll?: () => Promise<Array<Record<string, any>>>;
  /** The register's own columns. Without them the export falls back to the
      response's raw fields, which will not match the printed form. */
  columns?: RegisterColumn[];
  /**
   * The printed form's own sub-headings (e.g. its column letters), written as
   * a second CSV row so exports stay line-numbered against the paper form.
   */
  subHeaders?: string[];
  /** The register table. Optional: MOH 510 has no table implemented yet. */
  children?: React.ReactNode;
}

/**
 * The frame every drill-down register renders inside.
 *
 * Registers are opened from a value box on a report, so the trail back matters
 * more than a bare Back button: the breadcrumb shows where the figure came
 * from and lets the user step to either level. The table itself is wide -- the
 * MOH 366 register runs to 41 columns -- so it scrolls within the page rather
 * than forcing the whole layout sideways.
 */
const GENDERS: Record<string, string> = { M: 'Male', F: 'Female' };

/**
 * The rows loaded so far, out of those expected. Indeterminate until the first
 * batch is in -- the first query is the slow one -- or when the size is unknown.
 */
const LoadProgress: React.FC<{ loaded: number; expected?: number }> = ({ loaded, expected }) => {
  const known = typeof expected === 'number' && expected > 0;
  const total = known ? expected.toLocaleString() : '';
  const percent = known && loaded > 0 ? Math.min(Math.round((loaded / expected) * 100), 100) : null;
  const helperText =
    loaded > 0
      ? `${loaded.toLocaleString()}${known ? ` of ${total}` : ''} clients loaded`
      : `Fetching ${known ? `${total} ` : ''}clients…`;
  return (
    <ProgressBar
      className={styles.loadProgress}
      label={percent === null ? 'Loading clients' : `Loading clients · ${percent}%`}
      helperText={helperText}
      max={known ? expected : undefined}
      value={known && loaded > 0 ? Math.min(loaded, expected) : undefined}
    />
  );
};

const RegisterLayout: React.FC<RegisterLayoutProps> = ({
  parentLabel,
  parentPath,
  hideBreadcrumb = false,
  onBack,
  title,
  heading: headingProp,
  location,
  locationClinics = [],
  isLoading,
  loadProgress,
  isEmpty,
  page,
  pageSize,
  total,
  isTotalExact = true,
  onPageChange,
  fetchAll,
  columns,
  subHeaders,
  children,
}) => {
  /* The same register serves every indicator that links to it, so without this
     each drill-down looks identical no matter which box was clicked. */
  const [params] = useSearchParams();
  const [isExporting, setIsExporting] = React.useState(false);
  const indicator = params.get('indicator') ?? params.get('indicators');
  /* The report passes the row label it displayed, so the crumb reads the way
     the figure was labelled on the form. `formatIndicatorName` is the fallback
     for links made before the label was carried through. */
  const label = params.get('label');
  const gender = params.get('gender');
  const startDate = params.get('startDate');
  const endDate = params.get('endDate');
  const locationUuids = params.get('locationUuids');

  /* Where the drill-down came from. Registers shared by two reports cannot
     name their parent as a constant, so the link says which one it was; the
     props remain the fallback for links made before it was carried. */
  const from = params.get('from');
  const parent = (from && REPORT_PARENTS[from]) || { label: parentLabel, path: parentPath ?? '' };

  /* The crumb has to carry the period, not just the path: a report that does
     not keep its figures in session storage regenerates from its URL, and
     linking to the bare path would land the user on the placeholder instead of
     the figures the register was opened from. */
  const parentQuery = new URLSearchParams();
  if (locationUuids) parentQuery.append('locationUuids', locationUuids);
  if (startDate) parentQuery.append('startDate', startDate);
  if (endDate) parentQuery.append('endDate', endDate);
  parentQuery.append('regen', '1');
  /* back to the report tab the register was opened from, e.g. a summary view */
  const view = params.get('view');
  if (view) parentQuery.append('view', view);
  const section = params.get('section');
  if (section) parentQuery.append('section', section);
  const parentLink = parentQuery.toString() ? `${parent.path}?${parentQuery}` : parent.path;

  const heading =
    headingProp ??
    (label
      ? `${label}${gender && GENDERS[gender] ? ` (${GENDERS[gender]})` : ''}`
      : formatIndicatorName(indicator ?? ''));

  /* Exports every page, not the one on screen: the DOM only holds the current
     page once paginated, so a scrape would silently export 50 of 2,000. */
  const exportCsv = async () => {
    if (!fetchAll) {
      return;
    }

    setIsExporting(true);

    try {
      const all = await fetchAll();
      const slug = [title, label ?? indicator, startDate, endDate]
        .filter(Boolean)
        .join('-')
        .replace(/[^a-z0-9]+/gi, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase();

      downloadCsv(columns ? columnsToCsv(all, columns, { subHeaderRow: subHeaders }) : rowsToCsv(all), `${slug}.csv`);
    } catch (error) {
      showReportError('the register export', error);
    } finally {
      setIsExporting(false);
    }
  };

  const canExport = !isLoading && !isEmpty;
  const pageSizeOrDefault = pageSize ?? 50;

  const period =
    startDate && endDate
      ? `${formatDate(new Date(startDate), { mode: 'standard', time: false, noToday: true })} to ${formatDate(
          new Date(endDate),
          { mode: 'standard', time: false, noToday: true },
        )}`
      : null;

  return (
    <div className={styles.register}>
      {!hideBreadcrumb &&
        (onBack ? (
          <div className={styles.breadcrumb}>
            <Button kind="ghost" size="sm" renderIcon={ArrowLeft} onClick={onBack} className={styles.back}>
              {parent.label}
            </Button>
            <h3 className={styles.title}>{heading || title}</h3>
          </div>
        ) : (
          <Breadcrumb noTrailingSlash className={styles.breadcrumb}>
            <BreadcrumbItem>
              <Link to="/">All reports</Link>
            </BreadcrumbItem>
            <BreadcrumbItem>
              <Link to={parentLink}>{parent.label}</Link>
            </BreadcrumbItem>
            <BreadcrumbItem isCurrentPage>
              <h3 className={styles.title}>{heading || title}</h3>
            </BreadcrumbItem>
          </Breadcrumb>
        ))}

      {/* Register, period and the export sit on one line: they all describe the
          table below, and splitting them stacked two sparse rows above it. */}
      {(indicator || period || canExport) && (
        <div className={styles.context}>
          {/* Register and period read as one caption for the table, so they
              share a panel rather than sitting as two loose fragments. */}
          <span className={styles.summary}>
            <span className={styles.summaryTitle}>{title}</span>
            <span className={styles.period}>
              {period && (
                <>
                  <Calendar size={14} />
                  {period}
                </>
              )}
              {location && (
                <span className={styles.location}>
                  <Location size={14} />
                  <FacilityClinics name={location} clinics={locationClinics} />
                </span>
              )}
              {typeof total === 'number' && total > 0 && (
                <span>
                  {isTotalExact ? `${total.toLocaleString()} patients` : `${total.toLocaleString()}+ patients`}
                </span>
              )}
            </span>
          </span>
          {canExport && fetchAll && (
            <Button
              kind="tertiary"
              size="sm"
              renderIcon={Download}
              onClick={exportCsv}
              disabled={isExporting}
              className={styles.export}
            >
              {isExporting ? 'Preparing…' : 'Export CSV'}
            </Button>
          )}
        </div>
      )}

      {isLoading && loadProgress && <LoadProgress {...loadProgress} />}

      {isLoading && <RegisterSkeleton />}

      {!isLoading && isEmpty && (
        <Layer className={styles.empty}>
          <Document size={32} className={styles.emptyIcon} />
          <h4>No records to list</h4>
          <p>No clients matched this indicator for the selected period and facility.</p>
        </Layer>
      )}

      {canExport && (
        <>
          <div className={styles.tableScroll}>{children}</div>
          {onPageChange && typeof total === 'number' && total > pageSizeOrDefault && (
            <Pagination
              className={styles.pagination}
              page={page}
              pageSize={pageSizeOrDefault}
              pageSizes={[25, 50, 100, 200]}
              totalItems={total}
              size="sm"
              onChange={onPageChange}
            />
          )}
        </>
      )}
    </div>
  );
};

export default RegisterLayout;
