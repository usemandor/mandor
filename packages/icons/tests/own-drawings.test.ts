import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

import { checkCodiconPriority } from '../tools/check-codicon-priority.mjs';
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
/** A bar one pixel wide inside the margin: a line drawing that keeps the standard. */
const FINE = `${ROOT}<path d="M1.5 7.5H14.5A.5.5 0 0 1 14.5 8.5H1.5A.5.5 0 0 1 1.5 7.5Z"/></svg>`;
/** What a drawing of ours says of the Codicons looked at; the one named serves nothing here. */
const LOOKED = { considered: ['add'], reason: 'Ninguno sirve.' };

const tempRoots: string[] = [];

afterEach(async () => {
    await Promise.all(
        tempRoots
            .splice(0)
            .map((root) => rm(root, { recursive: true, maxRetries: 10, force: true })),
    );
});

/** A package of one drawing of ours, with the hash of what it cites. */
async function packageWith(
    svg: string,
    fields: Record<string, unknown>,
    name: string,
): Promise<string> {
    const root = await mkdtemp(join(tmpdir(), 'mandor-own-drawing-'));
    const source = {
        origin: 'own',
        file: 'authoring/mark.svg',
        sha256: createHash('sha256').update(svg).digest('hex'),
        license: 'x',
        ...LOOKED,
        ...fields,
    };
    const manifest = { provider, intentions: { [name]: { state: 'approved', source } } };

    tempRoots.push(root);
    await mkdir(join(root, 'authoring'));
    await writeFile(join(root, 'authoring/mark.svg'), svg, 'utf8');
    await writeFile(join(root, 'icon-sources.json'), JSON.stringify(manifest), 'utf8');

    return root;
}

async function read(svg: string, fields: Record<string, unknown> = {}, name = 'sample') {
    const root = await packageWith(svg, fields, name);

    return readIconSources({ packageRoot: root, providerRoot });
}

describe('a drawing that is not a Codicon', () => {
    it('owes the standard of Codicons, and fails by name', async () => {
        await expect(read(BLEEDING)).rejects.toThrow(/sample: ink from x 0/);
        await expect(read(SOLID)).rejects.toThrow(/sample: stroke/);
    });

    it('owes only the box when its weight is its own, as a brand does', async () => {
        const { intentions } = await read(SOLID, { ownWeight: true });

        expect(intentions['sample']?.svg).toBe(SOLID);
        await expect(read(BLEEDING, { ownWeight: true })).rejects.toThrow(/sample: ink from x 0/);
    });
});

describe('a Codicon comes first', () => {
    it('asks a drawing of ours which Codicons were looked at and why none serves', async () => {
        await expect(read(FINE, { considered: [] })).rejects.toThrow(/sample: .*"considered"/);
        await expect(read(FINE, { reason: ' ' })).rejects.toThrow(/sample: .*"reason"/);
    });

    it('rejects a Codicon that was not there to be looked at', async () => {
        await expect(read(FINE, { considered: ['no-such'] })).rejects.toThrow(/"no-such"/);
    });

    it('asks for every Codicon whose name or alias holds a word of the intention', async () => {
        await expect(read(FINE, { considered: ['export'] }, 'export')).rejects.toThrow(
            /export: Codicon "chat-export"/,
        );
        await expect(
            read(FINE, { considered: ['export', 'chat-export'] }, 'export'),
        ).resolves.toBeDefined();
        await expect(read(FINE, {}, 'repl')).rejects.toThrow(/Codicon "terminal"/);
        await expect(read(FINE, { considered: ['console'] }, 'repl')).resolves.toBeDefined();
    });

    it('takes no word that only groups intentions for the name of a drawing', () => {
        const catalogue = [{ names: ['origin-story'], tags: [], description: '' }];
        const source = { reason: 'Ninguno sirve.' };

        function judging(intention: string, considered: string[]) {
            return () => {
                checkCodiconPriority(intention, { ...source, considered }, catalogue);
            };
        }

        expect(judging('origin-mark', ['origin-story'])).not.toThrow();
        expect(judging('origin-story', [])).toThrow(/origin-story: Codicon "origin-story"/);
    });
});
