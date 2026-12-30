// `keep-called-models.ts`: a model something that stays calls is not removed, whether the plan
// proposes it or the person ticks it. The whole plan of a second import is in
// `apps/cli/tests/unit-node/import/reimport-models.test.ts`.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ImportPlan, ImportPlanEntry } from '@mandor/interop-core';

import {
    applyImportPlan,
    createModel,
    createWorkspace,
    readModelSchemas,
    writeRepoTree,
} from '../../src/index.js';
import { keepCalledModels, sparingCalledModels } from '../../src/import/keep-called-models.js';

const WORKSPACE = 'api';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-called-models-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: WORKSPACE, name: 'API', kind: 'sync' });
    await createModel(root, WORKSPACE, { name: 'Order', schema: '{"$ref":"Note"}' });
    await createModel(root, WORKSPACE, { name: 'Note', schema: '{}' });
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 10 });
});

function removal(name: string, selected: boolean): ImportPlanEntry {
    return { class: 'removal', place: 'model', route: name, name, selected, resource: null };
}

/** A request the import writes over, with that schema for its body. */
function written(schema: string): ImportPlanEntry {
    const route = 'shop/buy';

    return {
        class: 'update',
        place: 'item',
        route,
        name: 'Buy',
        selected: true,
        resource: {
            place: 'item',
            itemKind: 'http',
            route,
            name: 'Buy',
            fields: { bodySchema: schema },
            origin: { kind: 'openapi', sourceId: 's' },
            degradations: [],
        },
    };
}

function planOf(...entries: ImportPlanEntry[]): ImportPlan {
    return { identity: null, entries };
}

async function names(): Promise<string[]> {
    return [...(await readModelSchemas(root, WORKSPACE)).keys()].toSorted((a, b) =>
        a.localeCompare(b),
    );
}

describe('the removal of a model', () => {
    it('is not proposed while a model that stays calls it', async () => {
        const plan = planOf(removal('Note', false));
        const kept = await keepCalledModels(root, WORKSPACE, plan, () => Promise.resolve(plan));

        expect(kept.entries).toEqual([]);
    });

    it('is proposed along with the one that calls it', async () => {
        const plan = planOf(removal('Order', false), removal('Note', false));
        const kept = await keepCalledModels(root, WORKSPACE, plan, () => Promise.resolve(plan));

        expect(kept.entries).toEqual(plan.entries);
    });

    it('is not proposed while something the document writes calls it', async () => {
        const plan = planOf(removal('Note', false), removal('Order', false));
        const whole = planOf(...plan.entries, written('{"$ref":"Note"}'));
        const kept = await keepCalledModels(root, WORKSPACE, plan, () => Promise.resolve(whole));

        expect(kept.entries).toEqual([removal('Order', false)]);
    });

    it('is proposed, and the one of a shared response the document still calls is not', async () => {
        const plan = planOf(removal('Note', false), removal('Order', false));
        const answers = written('{}');
        const called = {
            ...answers,
            resource: answers.resource && {
                ...answers.resource,
                fields: { examples: [{ $ref: 'Denied' }] },
            },
        };
        const denied = { ...removal('Denied', false), place: 'response' as const };
        const whole = planOf(...plan.entries, denied, called);
        const asked = planOf(...plan.entries, denied);
        const kept = await keepCalledModels(root, WORKSPACE, asked, () => Promise.resolve(whole));

        expect(kept.entries).toEqual(plan.entries);
    });

    /** The app shows no request of that name, but the file is the person's and calls the model. */
    it('is not proposed while a file with a name the app does not take calls it', async () => {
        const folder = join(root, 'workspaces', WORKSPACE, 'collections', 'shop');

        await mkdir(folder, { recursive: true });
        await writeFile(join(folder, 'Buy Now.yaml'), `bodySchema: '{"$ref":"Order"}'\n`);

        const plan = planOf(removal('Order', false));
        const kept = await keepCalledModels(root, WORKSPACE, plan, () => Promise.resolve(plan));

        expect(kept.entries).toEqual([]);
    });

    it('stays undone when the one that calls it was not chosen', async () => {
        const plan = planOf(removal('Order', false), removal('Note', true));

        await expect(sparingCalledModels(root, WORKSPACE, plan)).resolves.toEqual(
            planOf(removal('Order', false), removal('Note', false)),
        );
        await expect(applyImportPlan(root, WORKSPACE, plan)).resolves.toEqual([
            expect.objectContaining({ route: 'Order', ok: false, reason: 'excluded' }),
            expect.objectContaining({ route: 'Note', ok: false, reason: 'excluded' }),
        ]);
        await expect(names()).resolves.toEqual(['Note', 'Order']);
    });

    it('is carried out when both were chosen', async () => {
        await applyImportPlan(
            root,
            WORKSPACE,
            planOf(removal('Order', true), removal('Note', true)),
        );

        await expect(names()).resolves.toEqual([]);
    });
});
