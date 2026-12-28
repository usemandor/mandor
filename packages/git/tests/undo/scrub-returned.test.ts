import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as HeldBack from '../../src/repo/held-back.js';
import { returnedPaths, scrubReturned } from '../../src/undo/scrub-returned.js';
import { emptyPlan } from '../../src/undo/undo-plan.js';
import { CREATE, environment, origins, read, SHOW, WS } from '../support/origin.js';

/** What another program does between the look for secrets and the read of what was found. */
const meanwhile = vi.hoisted(() => ({ gone: '' }));

vi.mock('../../src/repo/held-back.js', async (importOriginal) => {
    const real = await importOriginal<typeof HeldBack>();

    return {
        ...real,
        holdingSecrets: async (root: string, files: readonly string[]): Promise<string[]> => {
            const held = await real.holdingSecrets(root, files);

            if (meanwhile.gone !== '') {
                await rm(join(root, meanwhile.gone));
            }

            return held;
        },
    };
});

const origin = origins();

const COPY = `${WS}/docs/env-copy.yaml`;
const BROKEN = `${WS}/environments/broken.yaml.bak`;

async function put(root: string, path: string, text: string): Promise<void> {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text, 'utf8');
}

describe('what comes back from the past alone', () => {
    afterEach(() => {
        meanwhile.gone = '';
    });

    it('is what git checks out and what is written where nothing stands', async () => {
        const { root } = await origin();
        const plan = emptyPlan();

        plan.checkout.add(SHOW);
        plan.writes.set(CREATE, 'x\n');
        plan.writes.set(COPY, 'x\n');
        plan.deletes.add(BROKEN);

        expect(await returnedPaths(root, plan)).toEqual([SHOW, COPY]);
    });

    it('returns without the value of a secret, and leaves a clean file byte for byte', async () => {
        const { root } = await origin();
        const clean = 'name: Ver\r\nurl: https://api.test\r\n';

        await put(root, SHOW, clean);
        await put(root, COPY, environment('s3cr3t', true));

        expect(await scrubReturned(root, [SHOW, COPY])).toEqual([]);
        expect(await read(root, SHOW)).toBe(clean);
        expect(await read(root, COPY)).toBe(environment('""', true));
    });

    it('leaves gone a file that another program removed while it was looked at', async () => {
        const { root } = await origin();

        await put(root, COPY, environment('s3cr3t', true));
        meanwhile.gone = COPY;

        expect(await scrubReturned(root, [COPY])).toEqual([]);
        expect(await read(root, COPY)).toBeNull();
    });

    it('does not return what the value cannot be taken out of, and names it', async () => {
        const { root } = await origin();
        const unreadable = 'variables:\n  - secret: true\n value: s3cr3t\n';
        const named = `${WS}/environments/named.yaml`;

        await put(root, BROKEN, unreadable);
        await put(root, named, `name: Prod\n${unreadable}`);

        expect(await scrubReturned(root, [BROKEN, named])).toEqual(['broken.yaml.bak', 'Prod']);
        expect(await read(root, BROKEN)).toBeNull();
        expect(await read(root, named)).toBeNull();
    });
});
