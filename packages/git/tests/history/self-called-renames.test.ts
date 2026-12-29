import { describe, expect, it, vi } from 'vitest';

import type * as gitRun from '../../src/git/run.js';
import type { ChangedFile, HistoryEntry } from '../../src/history/history-entry.js';
import { logHistory } from '../../src/history/log-history.js';
import { markSelfCalledRenames } from '../../src/history/self-called-renames.js';
import { blobOf, origins, saved, WS } from '../support/origin.js';

const { asked } = vi.hoisted(() => ({ asked: [] as string[] }));

// Git as it is, with a note of every time it is asked for a text.
vi.mock('../../src/git/run.js', async (importOriginal) => {
    const git = await importOriginal<typeof gitRun>();

    function runText(args: string[], root: string): Promise<string> {
        asked.push(args[0] ?? '');

        return git.runText(args, root);
    }

    return { ...git, runText };
});

const origin = origins();

const OLD = `${WS}/models/Node.model.yaml`;
const NEW = `${WS}/models/trees/Link.model.yaml`;
const OTHER = 'workspaces/other/models/Link.model.yaml';

function calling(name: string): string {
    return `schema: |-\n  {"items": {"$ref": "${name}"}}\n`;
}

/** The files of a change that took `OLD` away and brought each of `came`, with their texts. */
async function change(came: Record<string, string>): Promise<HistoryEntry> {
    const { root } = await origin();

    await saved(root, { [OLD]: calling('Node') });

    const before = await blobOf(root, OLD);

    await saved(root, { [OLD]: null, ...came });

    const added = await Promise.all(
        Object.keys(came).map(async (path): Promise<ChangedFile> => ({
            path,
            status: 'added',
            before: null,
            after: await blobOf(root, path),
        })),
    );
    const entry: HistoryEntry = {
        id: 'HEAD',
        parent: null,
        author: '',
        email: '',
        at: '',
        message: '',
        files: [{ path: OLD, status: 'deleted', before, after: null }, ...added],
    };
    const [marked = entry] = await markSelfCalledRenames(root, [entry]);

    return marked;
}

function renamedFrom(entry: HistoryEntry): (string | undefined)[] {
    return entry.files.map((file) => file.renamedFrom);
}

describe('the renames of models that call themselves', () => {
    it('marks the file that came saying its own new name, wherever its folder is', async () => {
        const entry = await change({ [NEW]: calling('Link') });

        expect(renamedFrom(entry)).toEqual([undefined, OLD]);
    });

    it('marks none that says something else, or that came to another workspace', async () => {
        const entry = await change({
            [NEW]: calling('Node'.repeat(2)),
            [OTHER]: calling('Link'),
        });

        expect(renamedFrom(entry)).toEqual([undefined, undefined, undefined]);
    });

    it('asks git for no text when nothing came to the workspace the model left', async () => {
        asked.length = 0;

        const entry = await change({ [OTHER]: calling('Link') });

        expect(renamedFrom(entry)).toEqual([undefined, undefined]);
        expect(asked).not.toContain('cat-file');
    });
});

/** A model that calls itself, told from the others by what it says besides. */
function numbered(name: string, at: number): string {
    return `description: número ${String(at)}\n${calling(name)}`;
}

/** Fifty models in the files of `named`, the same fifty whatever they are called. */
function fifty(named: string): Record<string, string> {
    const files = Array.from({ length: 50 }, (_, at) => {
        const name = `${named}${String(at)}`;

        return [`${WS}/models/${name}.model.yaml`, numbered(name, at)] as const;
    });

    return Object.fromEntries(files);
}

describe('an API of models taken away for another', () => {
    it('reads each model that left once and none of those that came', async () => {
        const { root } = await origin();
        const gone = fifty('Node');

        await saved(root, gone);

        const taken = Object.fromEntries(Object.keys(gone).map((path) => [path, null]));

        await saved(root, { ...taken, ...fifty('Link') });
        asked.length = 0;

        const [entry] = await logHistory(root, ['-1']);
        const renamed = (entry?.files ?? []).filter((file) => file.renamedFrom !== undefined);

        expect(renamed).toHaveLength(50);
        expect(asked.filter((verb) => verb === 'cat-file')).toHaveLength(50);
        expect(asked).toHaveLength(51);
    });
});
