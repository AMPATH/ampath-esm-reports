import { Type } from '@openmrs/esm-framework';
export const configSchema = {
  etlBaseUrl: {
    _type: Type.String,
    _default: '/etl',
    _description: 'Base URL of the ETL service every report reads from, e.g. "/etl"',
  },
  hieBaseUrl: {
    _type: Type.String,
    _default: '/hie',
    _description: 'Base URL of the HIE service every report reads from, e.g. "/hie"',
  },
  /* Declared because the deployment sets it in this section. Nothing reads it
     yet; without it the config validator reports it as an unknown key. */
  subDomainUrl: {
    _type: Type.String,
    _default: '',
    _description: 'Origin this instance is served from',
  },
};

export type Config = {
  etlBaseUrl: string;
  hieBaseUrl: string;
  subDomainUrl: string;
};
