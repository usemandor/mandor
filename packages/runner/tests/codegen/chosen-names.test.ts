import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { grantLocalFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { chosenNamesOf } from '../../src/codegen/chosen-names.js';
import type { ResolvedRequest } from '../../src/request/resolved-request.js';

const PLACE = { workspaceId: 'payments', itemPath: 'shop/upload' };

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-chosen-names-'));
    await grantLocalFile(root, { ...PLACE, id: 'one', path: join(tmpdir(), 'desk', 'a.png') });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function namesOf(body: ResolvedRequest['body']): Promise<ReadonlyMap<string, string>> {
    return chosenNamesOf(root, PLACE, { method: 'POST', url: '', headers: [], body, settings: {} });
}

describe('the names of the files of a body about to be written as code', () => {
    it('gives the name of the file of a binary body, never where it is', async () => {
        await expect(namesOf({ type: 'binary', file: '', local: { id: 'one' } })).resolves.toEqual(
            new Map([['one', 'a.png']]),
        );
    });

    it('leaves out a field with no file chosen, and the text ones', async () => {
        const fields = [
            { key: 'a', value: '', enabled: true, kind: 'file' as const, local: { id: 'other' } },
            { key: 'b', value: 'x', enabled: true, kind: 'text' as const },
        ];

        await expect(namesOf({ type: 'form', fields })).resolves.toEqual(new Map());
    });
});
