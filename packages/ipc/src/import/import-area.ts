import type { Unsubscribe } from '../bridge/core-bridge.js';
import type { Empty, Result } from '../result/result.js';
import type { ImportApplyRequest, ImportApplied } from './import-apply.js';
import type { ImportPickRequest, ImportPicked } from './import-pick.js';
import type { ImportPlanBuildRequest, ImportPlanBuilt } from './import-plan-build.js';
import type { ImportProgressPush } from './import-progress.js';
import type { ImportRow, ImportRowsChanged } from './import-row.js';
import type {
    ImportAdd,
    ImportAdded,
    ImportForgetRequest,
    ImportRetryRequest,
    ImportStartRequest,
} from './import-tray.js';

/** Importing documents: the list main keeps of them, and the single document of before. */
export type ImportArea = {
    /** Lists what was chosen or dropped and answers at once; each row is read on its own. */
    add: (input: ImportAdd) => Promise<Result<ImportAdded>>;
    start: (input: ImportStartRequest) => Promise<Result<Empty>>;
    /** Takes out the rows that wait; the ones being written finish. */
    stop: () => Promise<Result<Empty>>;
    retry: (input: ImportRetryRequest) => Promise<Result<Empty>>;
    forget: (input: ImportForgetRequest) => Promise<Result<Empty>>;
    rows: () => Promise<Result<{ rows: ImportRow[] }>>;
    onRowsChanged: (handler: (push: ImportRowsChanged) => void) => Unsubscribe;
    /** Parses in main and answers the whole difference; the window keeps breathing meanwhile. */
    plan: (input: ImportPlanBuildRequest) => Promise<Result<ImportPlanBuilt>>;
    /** Writes the accepted plan as one commit and answers with what became of each entry. */
    apply: (input: ImportApplyRequest) => Promise<Result<ImportApplied>>;
    /** Asks main for the open dialog of the operating system; no files when it was cancelled. */
    pick: (input: ImportPickRequest) => Promise<Result<ImportPicked>>;
    /** Stops the read in course: a pick answers no files, a plan answers `import-cancelled`. */
    cancel: () => Promise<Result<Empty>>;
    /** How many files main has read of what was picked; the first push says it began. */
    onProgress: (handler: (push: ImportProgressPush) => void) => Unsubscribe;
};
