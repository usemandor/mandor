import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { bodiesDir, historyDir, historyFileName } from '@mandor/store-fs';
import { diskBodySpill } from '@mandor/runner';

import {
    deleteHistory,
    forgetWorkspaceHistory,
} from '../../../../src/main/history/delete-history.js';
import { historyEntryOf } from '../../../../src/main/history/history-entry-of.js';
import { recordHistory } from '../../../../src/main/history/history-writer.js';
import { idOf, responseOf, sendOf } from './history-fixture.js';

const BODY = 'c'.repeat(64);
const BROKEN_AT = '2026-09-02T00:00:00.000Z';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-history-delete-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true });
});

async function sent(n: number, response = responseOf(null)): Promise<void> {
    await recordHistory(root, await historyEntryOf(root, sendOf(root, n, { response })));
}

/** An entry cut short: its name says which send it is, its text does not parse. */
async function broken(n: number, text = '{"url": "http://localhost/?key=clear"'): Promise<void> {
    const dir = historyDir(root, 'pagos');

    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, historyFileName(BROKEN_AT, idOf(n))), text, 'utf8');
}

async function files(): Promise<string[]> {
    return (await readdir(historyDir(root, 'pagos'))).sort();
}

describe('deleting from the history', () => {
    it('takes the entries it cannot read with all the rest', async () => {
        await sent(1);
        await broken(2);

        await deleteHistory(root, { workspaceId: 'pagos', all: true });

        expect(await files()).toEqual([]);
    });

    it('takes them too when the workspace goes', async () => {
        await broken(2);

        await forgetWorkspaceHistory(root, 'pagos');

        expect(await files()).toEqual([]);
    });

    it('takes only the sends named, whether they can be read or not', async () => {
        await sent(1);
        await sent(2);
        await broken(3);

        await deleteHistory(root, { workspaceId: 'pagos', ids: [idOf(1), idOf(3)] });

        const left = await files();

        expect(left).toHaveLength(1);
        expect(left[0]).toContain(idOf(2));
    });

    /** What an entry that cannot be read spells is not known: it takes no body with it. */
    it('lets go of the bodies only the sends that go name', async () => {
        const body = await diskBodySpill(root);
        const stored = responseOf({
            kind: 'stored',
            ref: BODY,
            bytes: 100_000,
            contentType: 'text/plain',
        });

        await body.write(Buffer.from(BODY));
        await body.finish(BODY);
        await sent(1, stored);
        await sent(2, stored);
        await broken(3, `{"ref": "${BODY}"`);

        await deleteHistory(root, { workspaceId: 'pagos', ids: [idOf(1), idOf(3)] });
        await expect(readdir(bodiesDir(root))).resolves.toEqual([BODY]);

        await deleteHistory(root, { workspaceId: 'pagos', ids: [idOf(2)] });
        await expect(readdir(bodiesDir(root))).resolves.toEqual([]);
    });
});
