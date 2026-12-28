import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { bodiesDir, bodyFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { bodyHold, removeUnheldBodies } from '../../src/request/body-holds.js';

const REF = 'a'.repeat(64);
const OTHER = 'b'.repeat(64);

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-holds-'));
    await mkdir(bodiesDir(root), { recursive: true });
    await writeFile(bodyFile(root, REF), 'big body');
    await writeFile(bodyFile(root, OTHER), 'other body');
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function stored(ref = REF): Promise<boolean> {
    return stat(bodyFile(root, ref)).then(
        () => true,
        () => false,
    );
}

describe('the bodies a send in flight holds', () => {
    it('deletes a body nobody holds', async () => {
        await removeUnheldBodies(root, [REF]);

        expect(await stored()).toBe(false);
    });

    it('keeps a body from removal until the send that holds it lets it go', async () => {
        const hold = bodyHold(root);

        hold.keep(REF);
        await removeUnheldBodies(root, [REF]);

        expect(await stored()).toBe(true);

        hold.release();
        await removeUnheldBodies(root, [REF]);

        expect(await stored()).toBe(false);
    });

    /** Two sends can spill the same bytes: the body stays while any of them still needs it. */
    it('keeps a body two sends hold until both have let it go', async () => {
        const first = bodyHold(root);
        const second = bodyHold(root);

        first.keep(REF);
        second.keep(REF);
        first.release();
        await removeUnheldBodies(root, [REF]);

        expect(await stored()).toBe(true);

        second.release();
        await removeUnheldBodies(root, [REF]);

        expect(await stored()).toBe(false);
    });

    /** A send that lets go of its body does not let go of what another send of the origin holds. */
    it('keeps the body of another send of the origin when one send lets go', async () => {
        const first = bodyHold(root);
        const second = bodyHold(root);

        first.keep(REF);
        second.keep(OTHER);
        first.release();
        await removeUnheldBodies(root, [REF, OTHER]);

        expect(await stored(REF)).toBe(false);
        expect(await stored(OTHER)).toBe(true);
    });

    it('lets go of what it held once, however often the send releases', async () => {
        const hold = bodyHold(root);

        hold.keep(REF);
        hold.release();
        hold.release();
        await removeUnheldBodies(root, [REF]);

        expect(await stored()).toBe(false);
    });
});
