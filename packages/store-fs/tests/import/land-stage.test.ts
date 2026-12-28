import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { openStage, type ImportStage } from '../../src/import/import-stage.js';
import type { LandingDisk } from '../../src/import/landing-disk.js';
import { landStage } from '../../src/import/land-stage.js';
import { recoverStage, recoverStages } from '../../src/import/recover-stages.js';
import { WorkspaceGoneError } from '../../src/import/workspace-gone-error.js';
import { renameWithRetry } from '../../src/disk/rename-with-retry.js';
import { fileExists } from '../../src/disk/file-exists.js';
import { treeOf } from './tree-of.js';

const WS = join('workspaces', 'ws');
const PLACES = [
    join(WS, 'collections', 'collections.yaml'),
    join(WS, 'collections', 'api'),
    join(WS, 'collections', 'web'),
    join(WS, 'environments', 'old.yaml'),
];
/** Two moves for each place that had something and is replaced, one for the new and the gone. */
const MOVES = 6;

const BEFORE = {
    'workspaces/ws/collections/api/a.yaml': 'a',
    'workspaces/ws/collections/api/collection.yaml': 'api before',
    'workspaces/ws/collections/collections.yaml': 'order before',
    'workspaces/ws/environments/old.yaml': 'old environment',
    'workspaces/ws/workspace.yaml': 'workspace',
};

const AFTER = {
    'workspaces/ws/collections/api/b.yaml': 'b',
    'workspaces/ws/collections/api/collection.yaml': 'api after',
    'workspaces/ws/collections/collections.yaml': 'order after',
    'workspaces/ws/collections/web/collection.yaml': 'web',
    'workspaces/ws/workspace.yaml': 'workspace',
};

const STAGED = {
    'workspaces/ws/collections/api/b.yaml': 'b',
    'workspaces/ws/collections/api/collection.yaml': 'api after',
    'workspaces/ws/collections/collections.yaml': 'order after',
    'workspaces/ws/collections/web/collection.yaml': 'web',
};

let root: string;

async function fill(base: string, files: Record<string, string>): Promise<void> {
    for (const [path, text] of Object.entries(files)) {
        const file = join(base, ...path.split('/'));

        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, text, 'utf8');
    }
}

async function armed(): Promise<ImportStage> {
    const stage = await openStage(root);

    await fill(stage.new, STAGED);

    return stage;
}

/** A disk whose move number `at` does not come back: it throws, or the process dies there. */
function failing(at: number, how: () => Promise<void>): LandingDisk {
    let count = 0;

    return {
        move: (from, to) => (count++ === at ? how() : renameWithRetry(from, to)),
        forget: (file) => (count === at ? how() : rm(file)),
    };
}

function refusal(): Promise<void> {
    return Promise.reject(Object.assign(new Error('full'), { code: 'ENOSPC' }));
}

/** Runs until the disk stops answering, and leaves the work there, as a cut would. */
async function cutAt(at: number, work: (disk: LandingDisk) => Promise<void>): Promise<void> {
    let reached: () => void = () => undefined;
    const stopped = new Promise<void>((resolve) => {
        reached = resolve;
    });
    const disk = failing(at, () => {
        reached();

        return new Promise<void>(() => undefined);
    });

    await Promise.race([work(disk), stopped]);
}

async function stages(): Promise<string[]> {
    return readdir(join(root, '.mandor', 'import'));
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-land-'));

    await fill(root, BEFORE);
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('landStage', () => {
    it('puts every place where it goes and takes away what is gone', async () => {
        const stage = await armed();

        await landStage(root, stage, PLACES);

        expect(await treeOf(root)).toEqual(AFTER);
        expect(await fileExists(join(dirname(stage.new), 'landing.json'))).toBe(false);
    });

    it.each([0, 1, 2, MOVES - 1])('leaves all as it was when move %i fails', async (at) => {
        const stage = await armed();

        await expect(landStage(root, stage, PLACES, failing(at, refusal))).rejects.toMatchObject({
            code: 'ENOSPC',
        });
        expect(await treeOf(root)).toEqual(BEFORE);
        expect(await fileExists(join(dirname(stage.new), 'landing.json'))).toBe(false);
    });

    it('leaves all as it was when the journal cannot be removed the first time', async () => {
        const stage = await armed();
        let refused = false;
        const disk: LandingDisk = {
            move: (from, to) => renameWithRetry(from, to),
            forget: (file) => {
                if (refused) {
                    return rm(file);
                }

                refused = true;

                return refusal();
            },
        };

        await expect(landStage(root, stage, PLACES, disk)).rejects.toMatchObject({
            code: 'ENOSPC',
        });
        expect(await treeOf(root)).toEqual(BEFORE);
    });

    it('lands nothing when there is no place, and leaves no journal', async () => {
        const stage = await armed();

        await landStage(root, stage, []);

        expect(await treeOf(root)).toEqual(BEFORE);
        expect(await fileExists(join(dirname(stage.new), 'landing.json'))).toBe(false);
    });

    it('fails by name when the workspace was deleted, and leaves no folder of it', async () => {
        const stage = await armed();

        await rm(join(root, WS), { recursive: true, maxRetries: 10 });

        await expect(landStage(root, stage, PLACES)).rejects.toBeInstanceOf(WorkspaceGoneError);
        expect(await fileExists(join(root, WS))).toBe(false);
    });
});

describe('a landing cut half way', () => {
    it.each([0, 1, 2, 3, 4, 5, MOVES])('is undone, cut at step %i, twice over', async (at) => {
        const stage = await armed();

        await cutAt(at, (disk) => landStage(root, stage, PLACES, disk));
        await recoverStages(root);
        await recoverStages(root);

        expect(await treeOf(root)).toEqual(BEFORE);
        expect(await stages()).toEqual([]);
    });

    it.each([0, 1, 2, 3, 4])('is undone though the undoing is cut at step %i', async (at) => {
        const stage = await armed();

        await cutAt(MOVES, (disk) => landStage(root, stage, PLACES, disk));
        await cutAt(at, (disk) => recoverStage(dirname(stage.new), disk));
        await recoverStages(root);

        expect(await treeOf(root)).toEqual(BEFORE);
        expect(await stages()).toEqual([]);
    });
});
