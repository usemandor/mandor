// Many files rewritten as one change, all of them or none. Reaches `landTexts`, through the two
// writes that use it: putting a shared response on many requests and taking it off.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { LANDING_DISK, type LandingDisk } from '../../src/import/landing-disk.js';
import { recoverStages } from '../../src/import/recover-stages.js';
import { addResponseToRequests } from '../../src/named-response/add-to-requests.js';
import { removeResponseFromRequests } from '../../src/named-response/remove-from-requests.js';
import { namesOrNone } from '../../src/disk/directory-entries.js';
import { importStagesDir } from '../../src/repo/repo-path.js';
import { modelsWorkspace } from '../named-model/models-workspace.js';
import { RESPONSES } from '../named-response/shop-responses.js';

function request(name: string): string {
    return ['kind: request', `name: ${name}`, 'method: GET', 'url: /orders', ''].join('\n');
}

const NAMES = ['a', 'b', 'c'];

const FILES = {
    ...RESPONSES,
    ...Object.fromEntries(
        NAMES.map((name) => [`collections/shop/bulk/${name}.yaml`, request(name)]),
    ),
    'collections/shop/bulk/folder.yaml': 'name: Bulk\n',
};

/** A disk whose move number `at` does what `then` says instead. */
function diskStoppingAt(at: number, then: () => Promise<void>): LandingDisk {
    let moves = 0;

    return {
        ...LANDING_DISK,
        move: (from, to) => {
            moves += 1;

            return moves === at ? then() : LANDING_DISK.move(from, to);
        },
    };
}

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

beforeEach(async () => {
    workspace = await modelsWorkspace(FILES);
});

afterEach(async () => {
    await workspace.dispose();
});

async function held(): Promise<string[]> {
    return Promise.all(NAMES.map((name) => workspace.read(`collections/shop/bulk/${name}.yaml`)));
}

const AS_THEY_WERE = NAMES.map(request);

describe('a response put on many requests at once', () => {
    it('leaves no stage behind', async () => {
        const { root } = workspace;

        await addResponseToRequests(root, 'w1', { name: 'NotFound', under: 'shop/bulk' });

        expect(await namesOrNone(importStagesDir(root))).toEqual([]);
    });

    it('leaves every request as it was when one cannot be written', async () => {
        const disk = diskStoppingAt(4, () => Promise.reject(new Error('disk full')));

        await expect(
            addResponseToRequests(
                workspace.root,
                'w1',
                { name: 'NotFound', under: 'shop/bulk' },
                disk,
            ),
        ).rejects.toThrow('disk full');

        expect(await held()).toEqual(AS_THEY_WERE);
    });

    it('is undone at the next opening when the app closes half way', async () => {
        const { root } = workspace;
        let reached: () => void = () => undefined;
        const cut = new Promise<void>((resolve) => {
            reached = resolve;
        });
        const disk = diskStoppingAt(4, () => {
            reached();

            return new Promise(() => undefined);
        });

        void addResponseToRequests(root, 'w1', { name: 'NotFound', under: 'shop/bulk' }, disk);
        await cut;
        expect(await held().catch(() => 'half')).not.toEqual(AS_THEY_WERE);

        await recoverStages(root);

        expect(await held()).toEqual(AS_THEY_WERE);
    });

    it('is taken off all of them or none', async () => {
        const { root } = workspace;
        const { paths } = await addResponseToRequests(root, 'w1', {
            name: 'NotFound',
            under: 'shop/bulk',
        });
        const called = await held();
        const disk = diskStoppingAt(4, () => Promise.reject(new Error('disk full')));

        await expect(
            removeResponseFromRequests(root, 'w1', { name: 'NotFound', paths: paths }, disk),
        ).rejects.toThrow('disk full');

        expect(await held()).toEqual(called);
    });
});
