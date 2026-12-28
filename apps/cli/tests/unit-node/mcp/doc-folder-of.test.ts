import type { DocNode } from '@mandor/schema';
import { createDoc, createDocFolder } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { docFolderOf, folderPathOf, levelOf } from '../../../src/mcp/doc-folder-of.js';
import { findDoc } from '../../../src/mcp/doc-node-id.js';
import { type McpContext, servedWorkspaces } from '../../../src/mcp/mcp-context.js';
import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { NOTHING } from '../support/mcp-session.js';
import { testIo } from '../support/test-io.js';

const TOP = `${WORKSPACE}/_docs`;

let fixture: CliFixture;
let context: McpContext;

beforeEach(async () => {
    fixture = await startCliFixture();
    context = {
        io: testIo(['mcp'], { appData: fixture.appData }).io,
        repos: [],
        origin: null,
        app: null,
        allow: NOTHING,
        ended: new AbortController().signal,
    };
    await createDocFolder(fixture.root, WORKSPACE, '', { id: 'api', name: 'API' });
    await createDocFolder(fixture.root, WORKSPACE, 'api', { id: 'v2', name: 'Version 2' });
    await createDoc(fixture.root, WORKSPACE, { name: 'intro.md', title: 'Intro' });
});

afterEach(async () => {
    await fixture.stop();
});

async function folderOf(written: string): Promise<string> {
    const served = await servedWorkspaces(context);
    const found = served.find(({ workspace }) => workspace.id === WORKSPACE);

    if (found === undefined) {
        throw new Error('the workspace of the fixture is not served');
    }

    return docFolderOf(context, found, written);
}

describe('the folder of the docs a write lands in', () => {
    it('is the top by the id of the workspace or of its docs, and a folder by its path', async () => {
        await expect(folderOf(WORKSPACE)).resolves.toBe('');
        await expect(folderOf(TOP)).resolves.toBe('');
        await expect(folderOf(`${TOP}/api/v2`)).resolves.toBe('api/v2');
        await expect(folderOf(`${TOP}/API/Version 2`)).resolves.toBe('api/v2');
    });

    it('is never a doc, an id of something else or the docs of another workspace', async () => {
        await expect(folderOf(`${TOP}/intro.md`)).rejects.toThrow('is a doc, not a folder');
        await expect(folderOf(`${WORKSPACE}/pagos`)).rejects.toThrow(`or ${TOP} for the top`);
        await expect(folderOf('chat/_docs')).rejects.toThrow('moves inside its workspace');
    });

    it('takes the path of a place found, the top having none', async () => {
        expect(folderPathOf(await findDoc(context, TOP))).toBe('');
        expect(folderPathOf(await findDoc(context, `${TOP}/api`))).toBe('api');
    });
});

describe('what a folder of the tree holds', () => {
    const inner: DocNode = { kind: 'doc', path: 'a/b/one.md', name: 'one.md', title: 'One' };
    const tree: DocNode[] = [
        {
            kind: 'folder',
            path: 'a',
            title: 'A',
            children: [{ kind: 'folder', path: 'a/b', title: 'B', children: [inner] }],
        },
        { kind: 'folder', path: 'a-b', title: 'A B', children: [] },
        { kind: 'doc', path: 'c.md', name: 'c.md', title: 'C' },
    ];

    it('is the top as it reads, in a list of its own', () => {
        const top = levelOf(tree, '');

        expect(top).toEqual(tree);
        expect(top).not.toBe(tree);
    });

    it('is found at any depth, never in a folder whose name only starts the same', () => {
        expect(levelOf(tree, 'a/b')).toEqual([inner]);
        expect(levelOf(tree, 'a-b')).toEqual([]);
        expect(levelOf(tree, 'c.md')).toEqual([]);
    });
});
