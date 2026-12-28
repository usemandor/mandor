import { runText } from '../git/run.js';
import type { HistoryEntry } from './history-entry.js';
import { HISTORY_PATHS } from './history-paths.js';
import { HISTORY_FORMAT, parseHistory } from './parse-history.js';
import { markSelfCalledRenames } from './self-called-renames.js';

/**
 * The changes `log` finds with `args`, newest first. Merges are left out: what they bring is
 * already there as the changes of the other side. A move reads as one file leaving and another
 * arriving, so every file says what happened to itself.
 */
export async function logHistory(
    root: string,
    args: readonly string[],
    paths: readonly string[] = HISTORY_PATHS,
): Promise<HistoryEntry[]> {
    const output = await runText(
        [
            'log',
            '--no-merges',
            '--full-history',
            '--root',
            '--raw',
            '-z',
            '--no-abbrev',
            '--no-renames',
            `--format=${HISTORY_FORMAT}`,
            ...args,
            '--',
            ...paths,
        ],
        root,
    );

    return markSelfCalledRenames(root, parseHistory(output));
}
