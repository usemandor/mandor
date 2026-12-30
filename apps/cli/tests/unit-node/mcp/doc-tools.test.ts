import { listDocs, readDoc, replaceDoc } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.object({ name: z.string(), title: z.string(), hash: z.string() });
const READ = WRITTEN.extend({ text: z.string() });
const LISTED = z.object({ id: z.string(), docs: z.array(WRITTEN.extend({ id: z.string() })) });

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function create(): Promise<z.infer<typeof WRITTEN>> {
    return session.json(
        'create_doc',
        { workspace: WORKSPACE, title: 'Getting started', text: '# Hello\n\nAsk for a token.\n' },
        WRITTEN,
    );
}

function textOf(name: string): Promise<string> {
    return readDoc(fixture.root, WORKSPACE, name);
}

describe('the docs an agent writes', () => {
    it('writes one with its title and markdown, committed', async () => {
        const { name, hash } = await create();

        expect(await textOf(name)).toBe(
            '---\ntitle: Getting started\n---\n# Hello\n\nAsk for a token.\n',
        );
        expect(await session.json('list_docs', { workspace: WORKSPACE }, LISTED)).toEqual({
            id: `${WORKSPACE}/_docs`,
            docs: [{ id: `${WORKSPACE}/_docs/${name}`, name, title: 'Getting started', hash }],
        });
        expect(await session.json('get_doc', { workspace: WORKSPACE, name }, READ)).toMatchObject({
            title: 'Getting started',
            hash,
        });
        expect(lastCommit(fixture.root)).toBe('create doc Getting started');
    });

    it('keeps the title asked for over one the text opens with', async () => {
        const { name } = await session.json(
            'create_doc',
            { workspace: WORKSPACE, title: 'Asked', text: '---\ntitle: Other\n---\nBody.\n' },
            WRITTEN,
        );

        expect(await textOf(name)).toBe('---\ntitle: Asked\n---\nBody.\n');
    });

    it('changes the text under the title it has', async () => {
        const { name, hash } = await create();

        await session.json(
            'update_doc',
            { workspace: WORKSPACE, name, expectedHash: hash, text: 'New text.\n' },
            WRITTEN,
        );

        expect(await textOf(name)).toBe('---\ntitle: Getting started\n---\nNew text.\n');
        expect(lastCommit(fixture.root)).toBe('update doc Getting started');
    });

    it('takes back the whole text it was given to read', async () => {
        const { name, hash } = await create();
        const { text } = await session.json('get_doc', { workspace: WORKSPACE, name }, READ);

        await session.json(
            'update_doc',
            { workspace: WORKSPACE, name, expectedHash: hash, text },
            WRITTEN,
        );

        expect(await textOf(name)).toBe(text);
    });

    it('gives it another title and keeps its text', async () => {
        const { name, hash } = await create();

        await session.json(
            'update_doc',
            { workspace: WORKSPACE, name, expectedHash: hash, title: 'Start here' },
            WRITTEN,
        );

        expect(await textOf(name)).toContain('title: Start here\n---\n# Hello');
        expect(lastCommit(fixture.root)).toBe('rename doc Start here');
    });

    it('writes nothing over a doc saved since it was read', async () => {
        const { name, hash } = await create();

        await replaceDoc(fixture.root, WORKSPACE, name, 'Saved by the app.\n');

        const args = { workspace: WORKSPACE, name, expectedHash: hash, text: 'Mine.\n' };

        expect(await session.refusal('update_doc', args)).toContain('changed since');
        expect(await textOf(name)).toBe('Saved by the app.\n');
    });

    it('takes one away', async () => {
        const { name, hash } = await create();

        await session.json(
            'delete_doc',
            { workspace: WORKSPACE, name, expectedHash: hash },
            z.object({ deleted: z.string() }),
        );

        expect(await listDocs(fixture.root, WORKSPACE)).toEqual([]);
        expect(lastCommit(fixture.root)).toBe('delete doc Getting started');
    });
});
