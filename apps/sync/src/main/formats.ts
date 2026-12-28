import type { StartHostConfig } from '@mandor/host';
import {
    mandorFormatFor,
    brunoFormat,
    harFormat,
    insomniaFormat,
    openapiFormat,
    postmanFormat,
} from '@mandor/interop-formats';

/**
 * The documents Mandor Request reads and writes. OpenAPI, Postman, Insomnia, Bruno and HAR are
 * read here; all but HAR are written back, with the export. The workspace bundle goes both ways,
 * bound to this app: a bundle of the other is refused.
 */
export const SYNC_FORMATS: StartHostConfig['formats'] = [
    openapiFormat,
    postmanFormat,
    insomniaFormat,
    brunoFormat,
    harFormat,
    mandorFormatFor('sync'),
];

/** What an import keeps here, whatever the format: the CLI keeps the same, and a test says so. */
export const SYNC_KEEPS = {
    // Requests carry their own destination: connections and their messages have no place here.
    stores: ['request'],
    folderSettings: ['description', 'variables', 'auth', 'headers', 'responses'],
} satisfies Pick<StartHostConfig, 'stores' | 'folderSettings'>;
