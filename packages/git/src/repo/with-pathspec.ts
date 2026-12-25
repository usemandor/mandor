import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Names every path to one call of git: after `--` when a command line holds them, and through a
 * file that goes once git has read it when they came in more than one part.
 */
export async function withPathspec(
    parts: readonly string[][],
    call: (pathspec: string[]) => Promise<void>,
): Promise<void> {
    if (parts.length < 2) {
        await call(['--', ...parts.flat()]);

        return;
    }

    const dir = await mkdtemp(join(tmpdir(), 'mandor-paths-'));
    const file = join(dir, 'paths');

    try {
        await writeFile(file, parts.flat().join('\0'), 'utf8');
        await call([`--pathspec-from-file=${file}`, '--pathspec-file-nul']);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
}
