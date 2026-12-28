import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { PUBLISHED_CONTRACT_REVISIONS } from '../../../packages/schema/src/bundle/bundle-format.ts';
import { buildSite, SITE_URL } from '../../site/build-site.mjs';
import { writeContract } from '../../site/contract-files.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CONTRACT = 'packages/interop-formats/contract/workspace';
const SCHEMA = 'workspace.schema.json';

/** Every file under a folder, by its path from that folder, written with `/`. */
async function filesOf(folder) {
    const entries = await readdir(folder, { recursive: true, withFileTypes: true });

    return entries
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1))
        .map((path) => path.replaceAll('\\', '/'))
        .sort();
}

function sumOf(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

/** A repository with the folder of each revision named, holding the two files a site needs. */
async function repoWith(revisions) {
    const repoRoot = await mkdtemp(join(tmpdir(), 'mandor-contract-repo-'));

    for (const revision of revisions) {
        const folder = join(repoRoot, CONTRACT, revision);

        await mkdir(folder, { recursive: true });
        await writeFile(join(folder, SCHEMA), `{"revision":"${revision}"}\n`);
        await writeFile(join(folder, 'SHA256SUMS'), '');
    }

    return repoRoot;
}

describe('the contract in the built site', () => {
    let outDir = '';

    beforeAll(async () => {
        outDir = await mkdtemp(join(tmpdir(), 'mandor-site-'));
        await buildSite({ outDir, releases: [] });
    });

    afterAll(async () => {
        await rm(outDir, { recursive: true, maxRetries: 10, force: true });
    });

    it.each(PUBLISHED_CONTRACT_REVISIONS)(
        'serves revision %s with every file it has, byte for byte',
        async (revision) => {
            const source = join(ROOT, CONTRACT, revision);
            const served = join(outDir, 'schemas/workspace', revision);
            const names = await filesOf(source);

            expect(names).toContain(SCHEMA);
            expect(await filesOf(served)).toEqual(names);

            for (const name of names) {
                const original = await readFile(join(source, name));

                expect(await readFile(join(served, name)), name).toEqual(original);
            }
        },
    );

    it.each(PUBLISHED_CONTRACT_REVISIONS)(
        'serves the schema of %s where its own $id says it is',
        async (revision) => {
            const schema = JSON.parse(
                await readFile(join(outDir, 'schemas/workspace', revision, SCHEMA), 'utf8'),
            );

            expect(schema.$id).toBe(`${SITE_URL}schemas/workspace/${revision}/${SCHEMA}`);
        },
    );

    it.each(PUBLISHED_CONTRACT_REVISIONS)(
        'serves the sums of %s, and they hold for the files served',
        async (revision) => {
            const served = join(outDir, 'schemas/workspace', revision);
            const lines = (await readFile(join(served, 'SHA256SUMS'), 'utf8'))
                .split('\n')
                .filter((line) => line !== '');

            expect(lines.length).toBeGreaterThan(0);

            for (const line of lines) {
                const [sum, path] = line.split('  ');

                expect(sumOf(await readFile(join(served, path))), path).toBe(sum);
            }
        },
    );

    it('lists each published revision, oldest first, and names the newest as the latest', async () => {
        const index = JSON.parse(await readFile(join(outDir, 'schemas/index.json'), 'utf8'));
        const { workspace } = index;

        expect(Object.keys(index)).toEqual(['workspace']);
        expect(workspace.revisions.map((entry) => entry.revision)).toEqual([
            ...PUBLISHED_CONTRACT_REVISIONS,
        ]);
        expect(workspace.latest).toBe(PUBLISHED_CONTRACT_REVISIONS.at(-1));
    });

    it('gives each revision the address of its schema and sums, and the format it is for', async () => {
        const index = JSON.parse(await readFile(join(outDir, 'schemas/index.json'), 'utf8'));

        for (const entry of index.workspace.revisions) {
            const schema = JSON.parse(
                await readFile(join(outDir, 'schemas/workspace', entry.revision, SCHEMA), 'utf8'),
            );

            expect(entry.schema).toBe(`${SITE_URL}schemas/workspace/${entry.revision}/${SCHEMA}`);
            expect(entry.sums).toBe(`${SITE_URL}schemas/workspace/${entry.revision}/SHA256SUMS`);
            expect(schema.oneOf.map((branch) => branch.properties.formatVersion.const)).toEqual(
                schema.oneOf.map(() => entry.formatVersion),
            );
        }
    });
});

describe('the contract a site is given', () => {
    const folders = [];

    /** A repository holding the folders of these revisions. */
    async function repo(revisions) {
        const root = await repoWith(revisions);

        folders.push(root);

        return root;
    }

    /** What writing the contract of a repository into a new site folder does, for these published. */
    async function writeInto(repoRoot, published, siteUrl = SITE_URL) {
        const outDir = await mkdtemp(join(tmpdir(), 'mandor-contract-out-'));

        folders.push(outDir);
        await writeContract({ repoRoot, outDir, siteUrl, published });

        return outDir;
    }

    async function written(revisions, published) {
        return writeInto(await repo(revisions), published, 'https://example.test/docs/');
    }

    async function indexOf(outDir) {
        return JSON.parse(await readFile(join(outDir, 'schemas/index.json'), 'utf8')).workspace;
    }

    afterAll(async () => {
        await Promise.all(
            folders.map((folder) => rm(folder, { recursive: true, maxRetries: 10, force: true })),
        );
    });

    it('serves only the revisions it is told are published, not each folder it finds', async () => {
        const outDir = await written(['2.0.0', '3.0.0'], ['2.0.0']);
        const { revisions } = await indexOf(outDir);

        expect(await readdir(join(outDir, 'schemas/workspace'))).toEqual(['2.0.0']);
        expect(revisions.map((entry) => entry.revision)).toEqual(['2.0.0']);
    });

    it('orders revisions as numbers, so 2.10.0 comes after 2.9.0', async () => {
        const outDir = await written(['2.0.0', '2.9.0', '2.10.0'], ['2.10.0', '2.0.0', '2.9.0']);
        const { latest, revisions } = await indexOf(outDir);

        expect(revisions.map((entry) => entry.revision)).toEqual(['2.0.0', '2.9.0', '2.10.0']);
        expect(latest).toBe('2.10.0');
    });

    it('writes the addresses on the site address it is given, and the major as the format', async () => {
        const { revisions } = await indexOf(await written(['3.1.4'], ['3.1.4']));

        expect(revisions).toEqual([
            {
                revision: '3.1.4',
                formatVersion: 3,
                schema: `https://example.test/docs/schemas/workspace/3.1.4/${SCHEMA}`,
                sums: 'https://example.test/docs/schemas/workspace/3.1.4/SHA256SUMS',
            },
        ]);
    });

    it('stops, naming the revision, when a published revision has no folder', async () => {
        const repoRoot = await repo(['2.0.0']);

        await expect(writeInto(repoRoot, ['2.0.0', '2.1.0'])).rejects.toThrow(
            `The published revision 2.1.0 has no folder at ${CONTRACT}/2.1.0/.`,
        );
    });

    it.each(['2.0', 'v2.0.0', '2.0.0-beta.1', '', '2.x.0'])(
        'stops when the published revision "%s" is not MAJOR.MINOR.PATCH',
        async (revision) => {
            await expect(writeInto(await repo([]), [revision])).rejects.toThrow(
                `The published revision "${revision}" is not MAJOR.MINOR.PATCH.`,
            );
        },
    );

    it.each([SCHEMA, 'SHA256SUMS'])(
        'stops when a published revision is missing its %s',
        async (name) => {
            const repoRoot = await repo(['2.0.0']);

            await rm(join(repoRoot, CONTRACT, '2.0.0', name));

            await expect(writeInto(repoRoot, ['2.0.0'])).rejects.toThrow(
                `The published revision 2.0.0 has no ${name}.`,
            );
        },
    );

    it('stops when no revision is published, since the site would have no latest', async () => {
        await expect(writeInto(await repo([]), [])).rejects.toThrow(
            'No revision of the contract is published.',
        );
    });
});

describe('the pages workflow and the contract', () => {
    it('publishes again when the contract or the list of published revisions changes', async () => {
        const workflow = parse(await readFile(join(ROOT, '.github/workflows/pages.yml'), 'utf8'));

        expect(workflow.on.push.paths).toContain('packages/interop-formats/contract/**');
        expect(workflow.on.push.paths).toContain('packages/schema/src/bundle/bundle-format.ts');
    });
});
