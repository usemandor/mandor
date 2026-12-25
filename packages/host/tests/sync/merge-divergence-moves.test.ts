import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { commitAll, fastForward, fetchRemote, pushBranch } from '@mandor/git';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { forgetTexts } from '../../src/repo/known-texts.js';
import { WORKSPACE } from './merge-fixtures.js';
import {
    both,
    filesOf,
    merged,
    moves,
    question,
    removes,
    shared,
    type Side,
    TREE,
    writes,
} from './merge-moves-support.js';
import { machinesOf, removeMachines, type TwoMachines } from './two-machines.js';

/** An item long enough that a similar one is more alike than not. */
function item(name: string, header = 'v1', description = 'Entra al sistema'): string {
    return [
        `name: ${name}`,
        'method: POST',
        'url: https://api.example.test/session',
        `description: ${description}`,
        'headers:',
        '  - name: x-client',
        '    value: mandor',
        '    enabled: true',
        '  - name: x-version',
        `    value: ${header}`,
        '    enabled: true',
        '',
    ].join('\n');
}

const seeded = machinesOf({
    [WORKSPACE]: 'name: Pagos\n',
    'workspaces/pagos/environments/dev.yaml': item('Dev', 'dev-key'),
    [`${TREE}/collections.yaml`]: 'order:\n  - c1\n',
    [`${TREE}/c1/collection.yaml`]: 'name: Uno\norder:\n  - in\n  - f\n  - g\n',
    [`${TREE}/c1/in.yaml`]: item('Entrar'),
    [`${TREE}/c1/f/folder.yaml`]: 'name: Dos\norder:\n  - i\n',
    [`${TREE}/c1/f/i.yaml`]: item('Listar'),
    [`${TREE}/c1/g/folder.yaml`]: 'name: Tres\norder: []\n',
});

let machines: TwoMachines;

afterEach(async () => {
    forgetTexts(machines.mine.root);
    vi.unstubAllEnvs();
    await removeMachines(machines);
});

async function run(mine: Side, theirs: Side): Promise<number> {
    machines = await seeded();

    return merged(machines, mine, theirs);
}

const EDITED = item('Entrar', 'v2', 'Entra con clave');

describe('a file deleted and a similar one written (merge-divergence)', () => {
    it('leaves the new one as written and asks about the deleted one', async () => {
        const created: Side = both(removes('c1/in'), writes({ 'c1/out.yaml': item('Salir') }));

        await expect(run(created, writes({ 'c1/in.yaml': EDITED }))).resolves.toBe(1);
        expect(await question(machines.mine.root)).toMatchObject({
            path: `${TREE}/c1/in.yaml`,
            theirs: EDITED,
        });

        const tree = await shared(machines);

        expect(tree['c1/out.yaml']).toBe(item('Salir'));
        expect(tree['c1/in.yaml']).toBeUndefined();
    });

    it('does not pour the values of one environment into another', async () => {
        const dev = 'workspaces/pagos/environments/dev.yaml';
        const prod = 'workspaces/pagos/environments/prod.yaml';
        const swapped: Side = async (root) => {
            await rm(join(root, dev));
            await writeFile(join(root, prod), item('Prod', 'prod-key'), 'utf8');
        };

        const edited: Side = (root) =>
            writeFile(join(root, dev), item('Dev', 'other-dev-key'), 'utf8');

        await expect(run(swapped, edited)).resolves.toBe(1);
        expect(await question(machines.mine.root)).toMatchObject({ path: dev });
        await expect(readFile(join(machines.mine.root, prod), 'utf8')).resolves.toBe(
            item('Prod', 'prod-key'),
        );
    });
});

const MOVE = moves('c1/in', 'c1/g/in');
const EDIT = writes({ 'c1/in.yaml': EDITED });

describe('what one side moved and the other edited (merge-divergence)', () => {
    it.each([
        ['I', MOVE, EDIT],
        ['they', EDIT, MOVE],
    ])(
        '%s moved an item: the edit goes where it went, and nothing is asked',
        async (_, mine, theirs) => {
            await expect(run(mine, theirs)).resolves.toBe(0);

            const tree = await shared(machines);

            expect(tree['c1/g/in.yaml']).toBe(EDITED);
            expect(tree['c1/in.yaml']).toBeUndefined();
        },
    );

    it('asks at the new place about a field both changed', async () => {
        const mine = both(MOVE, writes({ 'c1/g/in.yaml': item('Entrar', 'v3') }));

        await expect(run(mine, EDIT)).resolves.toBe(1);
        expect(await question(machines.mine.root)).toMatchObject({
            path: `${TREE}/c1/g/in.yaml`,
            base: item('Entrar'),
            theirs: EDITED,
        });
        expect((await shared(machines))['c1/in.yaml']).toBeUndefined();
    });

    const FOLDER = moves('c1/f', 'c1/g/f', 'folder');
    const INSIDE = writes({
        'c1/f/folder.yaml': 'name: Otra\norder:\n  - i\n  - j\n',
        'c1/f/i.yaml': item('Listar', 'v2'),
        'c1/f/j.yaml': item('Nuevo'),
    });

    it.each([
        ['I', FOLDER, INSIDE],
        ['they', INSIDE, FOLDER],
    ])('%s moved a folder: what was done inside goes with it', async (_, mine, theirs) => {
        await expect(run(mine, theirs)).resolves.toBe(0);

        const tree = await shared(machines);

        expect(tree['c1/g/f/folder.yaml']).toContain('name: Otra');
        expect(tree['c1/g/f/i.yaml']).toBe(item('Listar', 'v2'));
        expect(tree['c1/g/f/j.yaml']).toBe(item('Nuevo'));
        expect(tree['c1/f/']).toBeUndefined();
    });

    it('keeps one copy, where this side put it, of what both moved elsewhere', async () => {
        const mine = both(MOVE, writes({ 'c1/g/in.yaml': item('Entrar', 'v2') }));
        const theirs = both(
            moves('c1/in', 'c1/f/in'),
            writes({ 'c1/f/in.yaml': item('Entrar', 'v1', 'Entra con clave') }),
        );

        await expect(run(mine, theirs)).resolves.toBe(0);

        const tree = await shared(machines);

        expect(tree['c1/g/in.yaml']).toBe(EDITED);
        expect(filesOf(tree).filter((name) => name.endsWith('in.yaml'))).toEqual(['c1/g/in.yaml']);
    });

    it('keeps this side when each moved a folder into the other one', async () => {
        const theirs = moves('c1/g', 'c1/f/g', 'folder');

        await expect(run(moves('c1/f', 'c1/g/f', 'folder'), theirs)).resolves.toBe(0);
        expect(filesOf(await shared(machines))).toEqual([
            'c1/collection.yaml',
            'c1/g/f/folder.yaml',
            'c1/g/f/i.yaml',
            'c1/g/folder.yaml',
            'c1/in.yaml',
            'collections.yaml',
        ]);
    });
});

describe('what one side moved and the other deleted (merge-divergence)', () => {
    it('stays deleted when the move changed nothing in it', async () => {
        await expect(run(MOVE, removes('c1/in'))).resolves.toBe(0);
        expect(filesOf(await shared(machines))).not.toContain('c1/g/in.yaml');
    });

    it('is asked about at its new place when it was edited too', async () => {
        const theirs = both(MOVE, writes({ 'c1/g/in.yaml': EDITED }));

        await expect(run(removes('c1/in'), theirs)).resolves.toBe(1);
        expect(await question(machines.mine.root)).toMatchObject({
            path: `${TREE}/c1/g/in.yaml`,
            theirs: EDITED,
        });
    });
});

/** An item whose headers are rows: moving one rewrites a few lines that git joins by itself. */
function rows(...names: string[]): string {
    const headers = names.map((name) => `  - name: ${name}\n    value: ${name}\n    enabled: true`);

    return `name: Entrar\nmethod: POST\nheaders:\n${headers.join('\n')}\n`;
}

describe('what both sides wrote and git joins by itself (merge-divergence)', () => {
    it('keeps one of a row both moved, not the two git would leave', async () => {
        const base = writes({ 'c1/in.yaml': rows('a', 'b', 'c', 'd', 'e') });
        const mine = writes({ 'c1/in.yaml': rows('b', 'c', 'a', 'd', 'e') });
        const theirs = writes({ 'c1/in.yaml': rows('b', 'c', 'd', 'e', 'a') });

        machines = await seeded();
        await base(machines.theirs);
        await commitAll(machines.theirs, 'rows');
        await pushBranch(machines.theirs, { url: machines.bare.url });
        await fetchRemote(machines.mine.root, { url: machines.bare.url });
        await fastForward(machines.mine.root);
        await merged(machines, mine, theirs);

        const text = (await shared(machines))['c1/in.yaml'] ?? '';

        expect(text.match(/name: a$/gmu)).toHaveLength(1);
    });
});
