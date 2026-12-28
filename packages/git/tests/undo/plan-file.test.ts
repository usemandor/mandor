import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { writeConflict } from '@mandor/store-fs';

import { describe, expect, it } from 'vitest';

import { planFile } from '../../src/undo/plan-file.js';
import { emptyPlan, plannedPaths } from '../../src/undo/undo-plan.js';
import {
    blobOf,
    changedFile,
    committed,
    CREATE,
    environment,
    GUIDE,
    LAYOUT,
    origins,
    QA,
    saved,
    SHOW,
} from '../support/origin.js';

const origin = origins();

const EDITED = 'name: Crear pedido\nurl: https://api.test/v2\nmethod: POST\n';

/** What planning the file `path` of the change `id` answers, with what it left in the plan. */
async function planned(root: string, id: string, path: string) {
    const file = await changedFile(root, id, path);
    const plan = emptyPlan();
    const now = await blobOf(root, path).catch(() => null);
    const reason = await planFile(root, plan, file, now);

    return { reason, plan };
}

describe('what taking one file back asks for', () => {
    it('has git bring a deleted file as it was, and delete an added one', async () => {
        const { root } = await origin();
        const added = `${SHOW}.note`;
        const id = await saved(root, { [SHOW]: null, [added]: 'x\n' });

        expect((await planned(root, id, SHOW)).plan.checkout).toEqual(new Set([SHOW]));
        expect((await planned(root, id, added)).plan.deletes).toEqual(new Set([added]));
    });

    it('takes only what the change did out of a file edited since', async () => {
        const { root } = await origin();
        const id = await saved(root, { [CREATE]: EDITED });

        await saved(root, { [CREATE]: EDITED.replace('POST', 'PUT') });

        const { reason, plan } = await planned(root, id, CREATE);

        expect(reason).toBeNull();
        expect(plan.writes.get(CREATE)).toBe(String(LAYOUT[CREATE]).replace('POST', 'PUT'));
    });

    it('writes nothing when what the change did was already taken out by hand', async () => {
        const { root } = await origin();
        const id = await saved(root, { [CREATE]: EDITED });

        await saved(root, { [CREATE]: String(LAYOUT[CREATE]).replace('POST', 'PUT') });

        const { reason, plan } = await planned(root, id, CREATE);

        expect(reason).toBeNull();
        expect(plannedPaths(plan)).toEqual([]);
    });

    it('says why a file cannot go back and plans nothing for it', async () => {
        const { root } = await origin();
        const edit = await saved(root, { [CREATE]: EDITED, [GUIDE]: null });

        await saved(root, {
            [CREATE]: EDITED.replace('/v2', '/v3'),
            [GUIDE]: 'another\n',
        });

        for (const [path, reason] of [
            [CREATE, 'conflict'],
            [GUIDE, 'occupied'],
        ] as const) {
            const found = await planned(root, edit, path);

            expect(found.reason).toBe(reason);
            expect(plannedPaths(found.plan)).toEqual([]);
        }
    });

    it('brings an environment back written without the value of its secret', async () => {
        const { root } = await origin();

        await committed(root, { [QA]: environment('s3cr3t', true) });

        const id = await committed(root, { [QA]: null });
        const { plan } = await planned(root, id, QA);

        expect(plan.checkout.size).toBe(0);
        expect(plan.writes.get(QA)).toBe(environment('""', true));
    });

    it('cannot bring back a secret it cannot take out, nor write over a conflict', async () => {
        const { root } = await origin();

        await committed(root, { [QA]: 'variables:\n  - secret: true\n value: s3cr3t\n' });

        const id = await committed(root, { [QA]: null });

        expect((await planned(root, id, QA)).reason).toBe('unreadable');

        const shown = await saved(root, { [CREATE]: null });

        await writeConflict(root, {
            path: CREATE,
            source: 'merge',
            base: null,
            theirs: 'name: Otra\n',
            at: '2026-01-01T00:00:00.000Z',
        });

        expect((await planned(root, shown, CREATE)).reason).toBe('in-conflict');
    });

    it('does not merge a secret it cannot take out of an earlier text', async () => {
        const { root } = await origin();

        await committed(root, { [QA]: 'variables:\n  - secret: true\n value: s3cr3t\n' });

        const id = await committed(root, { [QA]: environment('""', true) });

        await committed(root, { [QA]: environment('""', true).replace('QA', 'Pre') });

        expect((await planned(root, id, QA)).reason).toBe('unreadable');
    });

    it('finds a folder standing where the file was in the way', async () => {
        const { root } = await origin();
        const id = await saved(root, { [SHOW]: null });
        const file = await changedFile(root, id, SHOW);
        const plan = emptyPlan();

        await mkdir(join(root, SHOW));

        expect(await planFile(root, plan, file, null)).toBe('occupied');
        expect(plannedPaths(plan)).toEqual([]);
    });
});
