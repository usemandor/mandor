import type { Progress } from '@modelcontextprotocol/client';

import type { CliIo } from '../cli/cli-io.js';

export type TellProgress = (progress: Progress) => void;

/**
 * How far a run is, on stderr and only for a person watching: a program reads stdout, which stays
 * the answer alone, and one that asked for JSON asked for no more.
 */
export function toolProgress({ err }: Pick<CliIo, 'err'>, json: boolean): TellProgress | undefined {
    if (!err.live || json) {
        return undefined;
    }

    return ({ progress, total, message = '' }) => {
        err.write(`${String(progress)}/${String(total)}  ${message}\n`);
    };
}
