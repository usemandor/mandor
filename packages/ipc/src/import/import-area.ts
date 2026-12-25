import type { Empty, Result } from '../result/result.js';
import type { ImportRow, ImportRowsChanged } from './import-row.js';
import type {
    ImportAdd,
    ImportAdded,
    ImportForgetRequest,
    ImportRetryRequest,
    ImportStartRequest,
} from './import-tray.js';

/** Importing documents: the list main keeps of them and the queue that writes them. */
export type ImportArea = {
    /** Lists what was chosen or dropped and answers at once; each row is read on its own. */
    add: (input: ImportAdd) => Promise<Result<ImportAdded>>;
    start: (input: ImportStartRequest) => Promise<Result<Empty>>;
    /** Takes out the rows that wait; the ones being written finish. */
    stop: () => Promise<Result<Empty>>;
    retry: (input: ImportRetryRequest) => Promise<Result<Empty>>;
    forget: (input: ImportForgetRequest) => Promise<Result<Empty>>;
    rows: () => Promise<Result<{ rows: ImportRow[] }>>;
    /** Answers what stops listening. */
    onRowsChanged: (handler: (push: ImportRowsChanged) => void) => () => void;
};
