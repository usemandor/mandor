import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { MAX_SCHEMA_BYTES } from '@mandor/graphql';
import type { WorkspaceData } from '@mandor/interop-core';
import { createWorkspace, inTurn, writeRepoTree, writeSavedGraphqlSchema } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createExportReads, type ExportSource } from '../../src/export/export-reads.js';
import { limitsInForce, setLimitsInForce } from '../../src/limits/limits-in-force.js';

/** A turn is keyed by its repo: a folder per test keeps their counts apart. */
let root: string;
let source: ExportSource;
let read: ExportSource[];

function readOnce(asked: ExportSource): Promise<WorkspaceData> {
    read.push(asked);

    return Promise.resolve({ name: String(read.length) } as WorkspaceData);
}

function gate(): { open: () => void; closed: Promise<void> } {
    let open: () => void = () => undefined;
    const closed = new Promise<void>((resolve) => {
        open = resolve;
    });

    return { open, closed };
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-reads-'));
    source = { root, workspaceId: 'demo' };
    read = [];
});

afterEach(async () => {
    setLimitsInForce(null);
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the read an export is shown and written from', () => {
    it('reads once for the same repo, workspace and collection', async () => {
        const reads = createExportReads(readOnce);

        const shown = await reads.of(source);

        await expect(reads.of({ ...source })).resolves.toBe(shown);
        expect(read).toHaveLength(1);
    });

    it('reads again for another collection, workspace or repo, and keeps only the last', async () => {
        const reads = createExportReads(readOnce);

        await reads.of(source);
        await reads.of({ ...source, collection: 'pagos' });
        await reads.of({ ...source, workspaceId: 'otro' });
        await reads.of({ ...source, root: `${root}-otro` });
        await reads.of(source);

        expect(read).toHaveLength(5);
    });

    it('reads again once someone took the turn of the repo, whether the work failed or not', async () => {
        const reads = createExportReads(readOnce);

        await reads.of(source);
        await inTurn(root, () => Promise.resolve());
        await reads.of(source);
        await expect(inTurn(root, () => Promise.reject(new Error('disk')))).rejects.toThrow();
        await reads.of(source);
        await inTurn(`${root}-otro`, () => Promise.resolve());
        await reads.of(source);

        expect(read).toHaveLength(3);
    });

    it('waits for the save in flight, so it is not left out of what is read', async () => {
        const reads = createExportReads(readOnce);
        const saving = gate();
        const order: string[] = [];
        const save = inTurn(root, async () => {
            await saving.closed;
            order.push('saved');
        });
        const reading = reads.of(source).then(() => order.push('read'));

        saving.open();
        await Promise.all([save, reading]);

        expect(order).toEqual(['saved', 'read']);
    });

    it('reads again, in turn, what a save crossed while it was read, and keeps that one', async () => {
        const saving = gate();
        const order: string[] = [];
        const reads = createExportReads(async (asked) => {
            if (read.length === 0) {
                void inTurn(root, async () => {
                    await saving.closed;
                    order.push('saved');
                });
            }

            order.push('read');

            return readOnce(asked);
        });
        const reading = reads.of(source);

        saving.open();

        await expect(reading).resolves.toEqual({ name: '2' });
        await expect(reads.of(source)).resolves.toEqual({ name: '2' });
        expect(order).toEqual(['read', 'saved', 'read']);
    });

    it('reads again what failed because a save moved it while it was read', async () => {
        const reads = createExportReads(async (asked) => {
            const data = await readOnce(asked);

            if (read.length > 1) {
                return data;
            }

            await inTurn(root, () => Promise.resolve());

            throw new Error('ENOENT');
        });

        await expect(reads.of(source)).resolves.toEqual({ name: '2' });
    });

    it('shares the read that is under way', async () => {
        const reads = createExportReads(readOnce);

        const [one, other] = await Promise.all([reads.of(source), reads.of({ ...source })]);

        expect(other).toBe(one);
        expect(read).toHaveLength(1);
    });

    it('does not keep a read that failed', async () => {
        const reads = createExportReads(async (asked) => {
            const data = await readOnce(asked);

            if (read.length === 1) {
                throw new Error('EMFILE');
            }

            return data;
        });

        await expect(reads.of(source)).rejects.toThrow('EMFILE');
        await expect(reads.of(source)).resolves.toEqual({ name: '2' });
    });

    it('forgets what it kept when released', async () => {
        const reads = createExportReads(readOnce);

        await reads.of(source);
        reads.release();
        await reads.of(source);

        expect(read).toHaveLength(2);
    });
});

describe('the read a person chose from', () => {
    it('is still the one that was shown after a save, and the next one shown takes its place', async () => {
        const reads = createExportReads(readOnce);
        const shown = await reads.of(source);

        await inTurn(root, () => Promise.resolve());

        await expect(reads.shown({ ...source })).resolves.toBe(shown);

        const next = await reads.of(source);

        expect(next).not.toBe(shown);
        await expect(reads.shown(source)).resolves.toBe(next);
        expect(read).toHaveLength(2);
    });

    it('is read when nothing of it was shown', async () => {
        const reads = createExportReads(readOnce);

        await reads.shown(source);
        await reads.shown({ ...source, collection: 'pagos' });

        expect(read).toEqual([source, { ...source, collection: 'pagos' }]);
    });
});

describe('the schemas an export reads from disk', () => {
    it('takes one past the shipped size once the limit is raised', async () => {
        const sdl = `type Query { a: String }\n# ${'x'.repeat(MAX_SCHEMA_BYTES)}\n`;

        await writeRepoTree(root, 'Demo');
        await createWorkspace(root, { id: 'demo', name: 'Demo', kind: 'sync' });
        await writeSavedGraphqlSchema(root, 'demo', { name: 'Big', sdl });
        await expect(createExportReads().of(source)).rejects.toThrow('past');

        setLimitsInForce({ ...limitsInForce(), schemaMb: 32 });
        const data = await createExportReads().of(source);

        expect(data.graphqlSchemas).toHaveLength(1);
    });
});
