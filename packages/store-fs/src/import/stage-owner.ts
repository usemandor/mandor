import { randomUUID } from 'node:crypto';

import { isRunning } from '../disk/is-running.js';

/** The name of a new stage: it says which process puts it together. */
export function stageName(): string {
    return `${String(process.pid)}-${randomUUID()}`;
}

/**
 * Whether another process that still runs is putting this stage together. Until it begins to
 * land, a stage is only dead weight once that process is gone.
 */
export function isBeingPut(name: string): boolean {
    const pid = Number(name.split('-', 1).join(''));

    return Number.isInteger(pid) && pid > 0 && pid !== process.pid && isRunning(pid);
}
