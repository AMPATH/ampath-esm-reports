import { useEffect, useRef, useState } from 'react';

import { type PatientListPage } from '../../resources/patient-list-page';
import { showReportError } from '../report-error';

type Fetcher = (paging: { startIndex: number; limit: number }) => Promise<PatientListPage>;

const BATCH_SIZE = 500;

/* Figures of a total loaded at once, so a large total is not one long queue
   yet the ETL server is not sent every figure's query together */
const PARALLEL_FIGURES = 4;

/* With the size known, a figure is read as this many pages at once: every
   request costs the server the whole query, so a few large pages load about as
   fast as one, yet still show progress as each arrives */
const PARALLEL_PAGES = 4;
const MAX_BATCH_SIZE = 5000;

interface AllRowsOptions {
  /** How many rows to expect in all (the figure clicked), when known */
  expected?: number;
  /**
   * Rows per request when the size is not known (a total's figures). For
   * endpoints where each request costs a fixed query whatever its size, a
   * larger batch means far fewer requests. Defaults to 500.
   */
  batchSize?: number;
}

/**
 * Every row of a linelist, fetched in batches.
 *
 * Sorting, filtering and export all have to see the whole list: sorting one
 * server page of 50 would present the top of that page as the top of the list.
 * A figure's linelist is one facility's clients for one month, so holding it
 * in memory is cheap; only the page on screen is rendered.
 *
 * Given several fetchers -- a total made of separate figures -- they are read a
 * few at a time, and their rows listed one figure after another.
 *
 * Given the number of rows to expect, a single figure is split into a few
 * pages fetched together. A page larger than asked for (an endpoint that does
 * not page) is taken as the whole list.
 */
export function useAllRows(fetcher: Fetcher | Fetcher[], deps: React.DependencyList, options: AllRowsOptions = {}) {
  const [rows, setRows] = useState<Array<Record<string, any>>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadedCount, setLoadedCount] = useState(0);

  /* A newer query supersedes one still loading, so its batches are discarded */
  const request = useRef(0);

  useEffect(() => {
    const id = ++request.current;

    setRows([]);
    setLoadedCount(0);
    setIsLoading(true);

    (async () => {
      const fetchers = Array.isArray(fetcher) ? fetcher : [fetcher];
      /* each figure's rows kept apart, so the list keeps the figures' order */
      const byFigure: Array<Array<Record<string, any>>> = fetchers.map(() => []);
      let loaded = 0;
      let next = 0;

      const expected = fetchers.length === 1 ? options.expected : undefined;
      const batchSize =
        expected && expected > 0
          ? Math.min(Math.max(Math.ceil(expected / PARALLEL_PAGES), BATCH_SIZE / 5), MAX_BATCH_SIZE)
          : Math.min(Math.max(options.batchSize ?? BATCH_SIZE, 1), MAX_BATCH_SIZE);

      /** One page into its place in the figure; whether it was full (more may follow) */
      const readPage = async (index: number, pages: Array<Array<Record<string, any>>>, slot: number) => {
        const page = await fetchers[index]({ startIndex: slot * batchSize, limit: batchSize });
        if (id !== request.current) {
          return false;
        }
        pages[slot] = page.results;
        loaded += page.results.length;
        setLoadedCount(loaded);
        return page.results.length === batchSize;
      };

      const readFigure = async (index: number) => {
        const pages: Array<Array<Record<string, any>>> = [];
        /* the pages the expected size spans, together; then on, one at a time, while they come back full */
        const first = expected ? Math.max(Math.ceil(expected / batchSize), 1) : 1;
        const full = await Promise.all(Array.from({ length: first }, (_, slot) => readPage(index, pages, slot)));
        const oversized = pages.some((rows) => rows && rows.length > batchSize);

        for (let slot = first; full[full.length - 1] && !oversized && id === request.current; slot++) {
          full.push(await readPage(index, pages, slot));
        }
        /* an endpoint that ignores paging sends the whole list on every page */
        byFigure[index] = oversized ? pages.find((rows) => rows && rows.length > batchSize)! : pages.flat();
      };

      const worker = async () => {
        while (next < fetchers.length && id === request.current) {
          await readFigure(next++);
        }
      };

      try {
        await Promise.all(Array.from({ length: Math.min(PARALLEL_FIGURES, fetchers.length) }, worker));

        if (id !== request.current) {
          return;
        }

        setRows(byFigure.flat());
      } catch (error) {
        if (id === request.current) {
          showReportError('the linelist', error);
        }
      } finally {
        if (id === request.current) {
          setIsLoading(false);
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { rows, isLoading, loadedCount };
}
