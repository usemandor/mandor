import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { ConflictRecord } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { askedOf, clashOfRecord } from '../../src/conflict/clash-of-record.js';
import { summaryOfClash } from '../../src/conflict/summary-of-clash.js';
import { clashedRequest } from './clashed-request.js';

const ITEM = 'workspaces/pagos/collections/usuarios/login.yaml';
const AT = '2026-10-07T10:00:00.000Z';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-summary-'));
});

afterEach(async () => {
    await rm(root, { force: true, recursive: true, maxRetries: 10 });
});

async function put(path: string, text: string): Promise<void> {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text, 'utf8');
}

async function summaryOf(record: ConflictRecord) {
    const clash = await clashOfRecord(root, record, askedOf);

    return clash === null ? null : summaryOfClash(root, 'one', record, clash);
}

function recordOf(theirs: string): ConflictRecord {
    return { path: ITEM, source: 'merge', base: clashedRequest({}), theirs, at: AT };
}

describe('a clash as a row of the list (summary-of-clash)', () => {
    it('says where it sits by name, its method and how many places are open', async () => {
        await put('workspaces/pagos/workspace.yaml', 'name: Payments\n');
        await put('workspaces/pagos/collections/usuarios/collection.yaml', 'name: Users\n');
        await put(ITEM, clashedRequest({ accept: 'text/html', user: 'mine' }));

        const summary = await summaryOf(
            recordOf(clashedRequest({ accept: 'text/csv', user: 'theirs' })),
        );

        expect(summary).toMatchObject({
            id: 'one',
            name: 'Login',
            method: 'POST',
            place: { workspace: 'Payments', collection: 'Users' },
            open: 2,
            at: AT,
            source: 'merge',
        });
        expect(summary?.sections).toEqual(['headers', 'body']);
    });

    it('leaves out a name it cannot read', async () => {
        await put(ITEM, clashedRequest({ user: 'mine' }));

        const summary = await summaryOf(recordOf(clashedRequest({ user: 'theirs' })));

        expect(summary?.place).toEqual({});
    });
});
