import { serveDocumentReads } from '@mandor/host/document-worker';
import { serveImportReads } from '@mandor/host/import-worker';

import { ASYNC_FORMATS } from './formats.js';

// The bundle every import reads its files in, beside main. A shared document chooses what the
// parser runs; here it runs against a clock and a ceiling of memory, and main stays free. Each
// of the two answers only the worker started for it.
serveImportReads(ASYNC_FORMATS);
serveDocumentReads(ASYNC_FORMATS);
