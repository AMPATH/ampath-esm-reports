import { showSnackbar } from '@openmrs/esm-framework';

/**
 * A secondary source failed while the report itself generated: say so
 * without hiding the figures that did load.
 */
export function showReportWarning(title: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);

  console.warn(title, error);

  showSnackbar({
    kind: 'warning',
    title,
    subtitle: message,
    isLowContrast: false,
    autoClose: false,
  });
}
