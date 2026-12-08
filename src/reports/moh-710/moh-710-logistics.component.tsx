import React from 'react';
import classNames from 'classnames';

import { type OdooInventoryLine } from '../../resources/odoo-inventory-report.resource';
import { computeDoseBalance, HPV_CODE, LOGISTICS_ANTIGENS, sumAdministered } from './moh-710-logistics';
import styles from './moh-710.scss';

interface Moh710LogisticsProps {
  /** Odoo `moh710-logistics` lines keyed by antigen code. */
  stockLines: Record<string, OdooInventoryLine>;
  /** The flattened ETL MOH 710 result, for doses administered. */
  etlData: Record<string, unknown>;
}

const tableClass = classNames(styles.table, styles.tableBordered, styles.tableStriped);

const formatQty = (value: number | null) => (value === null ? '' : value);
const formatRate = (value: number | null) => (value === null ? '' : `${value}%`);

const ValueRow: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <tr>
    <td>{label}</td>
    <td>{value}</td>
  </tr>
);

/** MOH 710 Section B: the dose balance per antigen and the HPV dose balance. */
const Moh710Logistics: React.FC<Moh710LogisticsProps> = ({ stockLines, etlData }) => {
  const balances = LOGISTICS_ANTIGENS.map((antigen) => ({
    antigen,
    balance: computeDoseBalance(
      antigen.code ? stockLines[antigen.code] : undefined,
      sumAdministered(etlData, antigen.administeredKeys),
    ),
  }));
  const hpv = computeDoseBalance(stockLines[HPV_CODE], null);

  return (
    <>
      <div className={styles.container}>
        <p className={styles.title}>Section B Logistics Dose Balance</p>
        <div className={styles.tableContainer}>
          <table className={tableClass}>
            <thead>
              <tr>
                <th></th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {balances.map(({ antigen, balance }) => {
                const what = `${antigen.label} ${antigen.unit}`;
                return (
                  <React.Fragment key={`balance-${antigen.label}`}>
                    <ValueRow
                      label={`${what} in stock at the beginning of the month`}
                      value={formatQty(balance.beginning)}
                    />
                    <ValueRow label={`${what} received within the month`} value={formatQty(balance.received)} />
                    <ValueRow
                      label={`${what} remaining at the end of the month`}
                      value={formatQty(balance.remaining)}
                    />
                  </React.Fragment>
                );
              })}
              {balances
                .filter(({ antigen }) => antigen.totals)
                .map(({ antigen, balance }) => (
                  <React.Fragment key={`totals-${antigen.label}`}>
                    <ValueRow
                      label={`Total ${antigen.label} ${antigen.unit} stocked in the month`}
                      value={formatQty(balance.stocked)}
                    />
                    <ValueRow
                      label={`Total ${antigen.label} ${antigen.unit} used in the month`}
                      value={formatQty(balance.used)}
                    />
                    <ValueRow
                      label={`Total ${antigen.label} ${antigen.unit} wasted in the month`}
                      value={formatQty(balance.wasted)}
                    />
                    <ValueRow label={`${antigen.label} Wastage Rate (WR)`} value={formatRate(balance.wastageRate)} />
                  </React.Fragment>
                ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className={styles.container}>
        <p className={styles.title}>Section B: HPV Logistics Dose Balance</p>
        <div className={styles.tableContainer}>
          <table className={tableClass}>
            <thead>
              <tr>
                <th></th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              <ValueRow label="[A] Doses in stock at the beginning of the month" value={formatQty(hpv.beginning)} />
              <ValueRow label="[B] Doses received within the month" value={formatQty(hpv.received)} />
              <ValueRow label="[C] Total doses stocked in the month [A+B]" value={formatQty(hpv.stocked)} />
              <ValueRow label="[D] Doses remaining at the end of the month" value={formatQty(hpv.remaining)} />
              <ValueRow label="[E] Doses used in the month [C-D]" value={formatQty(hpv.used)} />
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};

export default Moh710Logistics;
