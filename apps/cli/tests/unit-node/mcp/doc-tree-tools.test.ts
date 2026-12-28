/**
 * The folders of the docs and their order as an agent sets them, with the tools that set them for
 * collections: doc-node, doc-node-id, doc-listing, doc-folder-tools and move-docs.
 */
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { docsDir, listDocs } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

type Line = {
    id: string;
    title: string;
    name?: string | undefined;
    docs?: Line[] | undefined;
};

const LINE: z.ZodType<Line> = z.lazy(() =>
    z.object({
        id: z.string(),
        title: z.string(),
        name: z.string().optional(),
        docs: z.array(LINE).optional(),
    }),
);
const LISTED = z.object({ id: z.string(), docs: z.array(LINE) });
const COPIES = z.object({ docs: z.array(z.unknown()) });
const MADE = z.object({ id: z.string(), committed: z.boolean() });
const WRITTEN = z.object({ id: z.string(), name: z.string() });

const TOP = `${WORKSPACE}/_docs`;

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

async function folder(name: string, parent = TOP): Promise<string> {
    return (await session.json('create_folder', { parent, name }, MADE)).id;
}

function doc(title: string, place: Record<string, unknown> = {}): Promise<z.infer<typeof WRITTEN>> {
    const args = { workspace: WORKSPACE, title, text: 'Text.\n', ...place };

    return session.json('create_doc', args, WRITTEN);
}

async function tree(): Promise<string[]> {
    const { docs } = await session.json('list_docs', { workspace: WORKSPACE }, LISTED);

    return drawn(docs);
}

/** The tree as the titles it reads, a folder ahead of what it holds. */
function drawn(lines: readonly Line[], under = ''): string[] {
    return lines.flatMap((line) =>
        line.docs === undefined
            ? [`${under}${line.title}`]
            : [`${under}${line.title}/`, ...drawn(line.docs, `${under}${line.title}/`)],
    );
}

/** What git still owes: a change of the tree leaves nothing of the docs behind. */
function uncommitted(): string {
    const args = ['status', '--porcelain', '--untracked-files=all', '--', '*/docs/*'];

    return execFileSync('git', args, { cwd: fixture.root, encoding: 'utf8' }).trim();
}

describe('the folders of the docs an agent makes', () => {
    it('makes one and one inside it, and lists them nested with their ids', async () => {
        const guides = await folder('Guides');

        await folder('Payments', guides);
        await doc('Intro', { folder: guides });

        expect(guides.startsWith(`${TOP}/`)).toBe(true);
        expect(await tree()).toEqual(['Guides/', 'Guides/Intro', 'Guides/Payments/']);
        expect(lastCommit(fixture.root)).toBe('create doc Intro');
        expect(uncommitted()).toBe('');
    });

    it('is reached by the titles of its path too', async () => {
        await folder('Payments', await folder('Guides'));
        await doc('Refunds', { folder: `${TOP}/Guides/Payments` });

        expect(await tree()).toContain('Guides/Payments/Refunds');
    });

    it('refuses a title two folders share, naming their ids', async () => {
        const first = await folder('Guides');
        const second = await folder('Guides');

        const said = await session.refusal('create_folder', {
            parent: `${TOP}/Guides`,
            name: 'Payments',
        });

        expect(said).toContain(first);
        expect(said).toContain(second);
    });

    it('takes no settings: a folder of docs has a name and nothing else', async () => {
        const said = await session.refusal('create_folder', {
            parent: TOP,
            name: 'Guides',
            description: 'The guides.',
        });

        expect(said).toContain('name');
        expect(await tree()).toEqual([]);
    });

    it('deletes one that holds nothing and refuses one that holds something', async () => {
        const guides = await folder('Guides');
        const empty = await folder('Old');

        await doc('Intro', { folder: guides });

        expect(await session.refusal('delete_folder', { id: guides })).toContain('delete_doc');
        expect((await session.call('delete_folder', { id: empty })).isError).toBe(false);
        expect(lastCommit(fixture.root)).toBe('delete folder Old');
        expect(await tree()).toEqual(['Guides/', 'Guides/Intro']);
        expect(uncommitted()).toBe('');
    });

    it('refuses to delete one holding a file that is no doc', async () => {
        const guides = await folder('Guides');
        const dir = join(docsDir(fixture.root, WORKSPACE), guides.slice(TOP.length + 1));

        await mkdir(dir, { recursive: true });
        await writeFile(join(dir, 'diagram.png'), 'x');

        expect(await session.refusal('delete_folder', { id: guides })).toContain('1 thing');
    });

    it('never deletes the docs themselves', async () => {
        await doc('Intro');

        expect(await session.refusal('delete_folder', { id: TOP })).toContain('top');
        expect(await listDocs(fixture.root, WORKSPACE)).toHaveLength(1);
    });
});

describe('the order of the docs an agent sets', () => {
    it('places a doc where it is asked to be born', async () => {
        await doc('Beta');
        await doc('Alpha', { position: 1 });

        expect(await tree()).toEqual(['Beta', 'Alpha']);
        expect(uncommitted()).toBe('');
    });

    it('orders a whole level in one call', async () => {
        const alpha = await doc('Alpha');
        const beta = await doc('Beta');
        const guides = await folder('Guides');

        await session.json(
            'move_node',
            { id: [beta.id, guides, alpha.id], parent: TOP, position: 0 },
            z.object({ moved: z.array(z.object({ id: z.string() })) }),
        );

        expect(await tree()).toEqual(['Beta', 'Guides/', 'Alpha']);
        expect(lastCommit(fixture.root)).toBe('reorder folder Payments');
        expect(uncommitted()).toBe('');
    });

    it('moves a doc into a folder, keeping the file name its links point at', async () => {
        const intro = await doc('Intro');
        const guides = await folder('Guides');

        const moved = await session.json(
            'move_node',
            { id: intro.id, parent: guides },
            z.object({ id: z.string(), name: z.string() }),
        );

        expect(moved).toMatchObject({ id: `${guides}/${intro.name}`, name: 'Intro' });
        expect(await tree()).toEqual(['Guides/', 'Guides/Intro']);
        expect(lastCommit(fixture.root)).toBe('move doc Intro to Guides');
        expect(uncommitted()).toBe('');
    });

    it('moves a folder with what it holds, and back to the top by the workspace id', async () => {
        const guides = await folder('Guides');
        const payments = await folder('Payments');

        await doc('Refunds', { folder: payments });

        const answer = z.object({ id: z.string() });
        const inside = await session.json('move_node', { id: payments, parent: guides }, answer);

        expect(await tree()).toEqual(['Guides/', 'Guides/Payments/', 'Guides/Payments/Refunds']);

        await session.json('move_node', { id: inside.id, parent: WORKSPACE }, answer);

        expect(await tree()).toEqual(['Guides/', 'Payments/', 'Payments/Refunds']);
        expect(uncommitted()).toBe('');
    });

    it('refuses a folder into itself, and a doc among the collections', async () => {
        const guides = await folder('Guides');
        const inner = await folder('Payments', guides);
        const intro = await doc('Intro');

        const into = await session.refusal('move_node', { id: guides, parent: inner });
        const out = await session.refusal('move_node', { id: intro.id, parent: 'payments/orders' });

        expect(into).toContain('itself');
        expect(out).toContain('_docs');
    });

    it('commits the order a deleted doc leaves behind', async () => {
        await doc('Beta');

        const alpha = await doc('Alpha', { position: 0 });
        const read = z.object({ hash: z.string() });
        const { hash } = await session.json(
            'get_doc',
            { workspace: WORKSPACE, name: alpha.name },
            read,
        );

        await session.json(
            'delete_doc',
            { workspace: WORKSPACE, name: alpha.name, expectedHash: hash },
            z.object({ deleted: z.string() }),
        );

        expect(uncommitted()).toBe('');
    });
});

describe('a file name two folders of docs hold', () => {
    it('lists both, and says of the one not read by name that it is a copy', async () => {
        const guides = await folder('Guides');
        const { name } = await doc('Uso', { folder: guides });
        const top = docsDir(fixture.root, WORKSPACE);

        await copyFile(join(top, guides.split('/').at(-1) ?? '', name), join(top, name));

        const { docs } = await session.json('list_docs', { workspace: WORKSPACE }, COPIES);

        expect(docs).toEqual([
            {
                id: guides,
                title: 'Guides',
                docs: [
                    {
                        id: `${guides}/${name}`,
                        name,
                        title: 'Uso',
                        duplicate: 'another doc uses the same file name',
                    },
                ],
            },
            { id: `${TOP}/${name}`, name, title: 'Uso', hash: expect.any(String) as string },
        ]);
    });
});
