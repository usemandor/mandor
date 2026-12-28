import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
    createRequestItem,
    REQUEST_ITEM_KIND,
    type RequestBody,
    type SendableOf,
} from '@mandor/schema';
import { grantLocalFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { waitingFilesOf } from '../../src/codegen/waiting-files.js';

const PLACE = { workspaceId: 'shop', itemPath: 'orders/x' };

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-waiting-'));
});

afterEach(() => rm(root, { recursive: true, maxRetries: 10, force: true }));

function waiting(body: RequestBody) {
    const item: SendableOf<'request'> = {
        ...createRequestItem({ name: 'x' }),
        body,
        kind: REQUEST_ITEM_KIND,
    };

    return waitingFilesOf(root, PLACE, item);
}

const local = { id: 'never-chosen-here' };

describe('the files a request waits for', () => {
    it('are its whole body or its fields with no file chosen on this computer', async () => {
        await expect(waiting({ type: 'binary', file: '' })).resolves.toEqual([null]);
        await expect(waiting({ type: 'binary', file: '', local })).resolves.toEqual([null]);
        await expect(
            waiting({
                type: 'form',
                fields: [
                    { key: 'a', value: '', enabled: true, kind: 'file' },
                    { key: 'b', value: '', enabled: true, kind: 'file', local },
                    { key: 'off', value: '', enabled: false, kind: 'file' },
                    { key: 'kept', value: 'fixtures/a.png', enabled: true, kind: 'file' },
                    { key: 'text', value: '', enabled: true, kind: 'text' },
                ],
            }),
        ).resolves.toEqual(['a', 'b']);
    });

    it('are none once a file is chosen on this computer', async () => {
        await grantLocalFile(root, { ...PLACE, id: 'one', path: join(root, 'a.png') });

        await expect(waiting({ type: 'binary', file: '', local: { id: 'one' } })).resolves.toEqual(
            [],
        );
    });

    it('are none of a body that names its file, or takes none', async () => {
        await expect(waiting({ type: 'binary', file: 'a.bin' })).resolves.toEqual([]);
        await expect(waiting({ type: 'none' })).resolves.toEqual([]);
    });
});
