import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

import { readIconSources } from '../tools/read-icon-sources.mjs';

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const providerRoot = join(packageRoot, '../../node_modules/@vscode/codicons');
const installed = JSON.parse(await readFile(join(providerRoot, 'package.json'), 'utf8')) as {
    version: string;
};
const provider = { package: '@vscode/codicons', version: installed.version };
const ROOT =
    '<svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" fill="currentColor">';
/** Ink to the very edge of the canvas: it breaks the margin, whatever its weight. */
const BLEEDING = `${ROOT}<path d="M0 0H16V16H0Z"/></svg>`;
/** A solid square inside the margin: fine for a brand, too heavy for a line drawing. */
const SOLID = `${ROOT}<path d="M2 2H14V14H2Z"/></svg>`;

const tempRoots: string[] = [];

afterEach(async () => {
    await Promise.all(
        tempRoots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
    );
});

/** A package of one drawing of ours, with the hash of what it cites. */
async function packageWith(svg: string, fields: Record<string, unknown> = {}): Promise<string> {
    const root = await mkdtemp(join(tmpdir(), 'mandor-own-drawing-'));
    const source = {
        origin: 'own',
        file: 'authoring/mark.svg',
        sha256: createHash('sha256').update(svg).digest('hex'),
        license: 'x',
        ...fields,
    };
    const manifest = { provider, intentions: { mark: { state: 'approved', source } } };

    tempRoots.push(root);
    await mkdir(join(root, 'authoring'));
    await writeFile(join(root, 'authoring/mark.svg'), svg, 'utf8');
    await writeFile(join(root, 'icon-sources.json'), JSON.stringify(manifest), 'utf8');

    return root;
}

async function read(svg: string, fields?: Record<string, unknown>) {
    const root = await packageWith(svg, fields);

    return readIconSources({ packageRoot: root, providerRoot });
}

describe('a drawing that is not a Codicon', () => {
    it('owes the standard of Codicons, and fails by name', async () => {
        await expect(read(BLEEDING)).rejects.toThrow(/mark: ink from x 0/);
        await expect(read(SOLID)).rejects.toThrow(/mark: stroke/);
    });

    it('owes only the box when its weight is its own, as a brand does', async () => {
        const { intentions } = await read(SOLID, { ownWeight: true });

        expect(intentions['mark']?.svg).toBe(SOLID);
        await expect(read(BLEEDING, { ownWeight: true })).rejects.toThrow(/mark: ink from x 0/);
    });
});
