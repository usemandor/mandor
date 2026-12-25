import type { Environment } from '@mandor/schema';

import { GLOBALS_ROW } from './globals-row.js';
import { scheduleGlobalsWrite } from './pending-globals-write.js';
import { scheduleValidEnvironmentWrite } from './pending-environment-write.js';
import { writableVariables } from './writable-variables.js';

/**
 * Writes what a row of the environments dialog holds where it lives: the globals as the one list
 * of the origin, an environment as a file of its workspace. Both wait for the typing to calm.
 * `landed` is told once the file holds all the row does: a line left out of the write lives only
 * on screen, and whoever holds it keeps holding it.
 */
export function scheduleRowWrite(
    workspaceId: string,
    next: Environment,
    landed?: () => void,
): void {
    const whole = writableVariables(next.variables)?.length === next.variables.length;
    const told = whole ? landed : undefined;

    if (next.id === GLOBALS_ROW) {
        scheduleGlobalsWrite(next.variables, told);

        return;
    }

    scheduleValidEnvironmentWrite(workspaceId, next, told);
}
