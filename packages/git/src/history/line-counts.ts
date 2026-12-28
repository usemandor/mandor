import { runText } from '../git/run.js';
import { HISTORY_PATHS } from './history-paths.js';

/** The lines a change added to a file and took from it. */
export type LineCount = { added: number; removed: number };

/** git writes `-` for a file it does not count, as a binary one. */
function counted(text: string): number {
    const lines = Number(text);

    return Number.isInteger(lines) ? lines : 0;
}

/** The lines one change added to a file and took from it: none for a file it left alone. */
export async function lineCounts(root: string, id: string): Promise<(path: string) => LineCount> {
    // `--root`: the first change counts even where the person's git hides it.
    const show = ['show', '--root', '--numstat', '--no-renames', '--format=', '-z', id];
    const output = await runText([...show, '--', ...HISTORY_PATHS], root);
    const counts = new Map<string, LineCount>();

    for (const record of output.split('\0')) {
        const [added = '', removed = '', path] = record.trimStart().split('\t');

        if (path !== undefined) {
            counts.set(path, { added: counted(added), removed: counted(removed) });
        }
    }

    return (path) => counts.get(path) ?? { added: 0, removed: 0 };
}
