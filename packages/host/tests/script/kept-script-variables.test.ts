import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { writesSettled } from '../../src/runtime/write-drain.js';
import { keptScriptVariables } from '../../src/script/kept-script-variables.js';

const keychain = vi.hoisted(() => ({ available: true }));

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble({
        available: () => keychain.available,
    }),
}));

const HERE = { origin: 'local', workspaceId: 'ws', environmentId: 'dev' };
const NONE = { ...HERE, environmentId: null };
const OTHER = { ...HERE, workspaceId: 'other' };

let userData: string;
let logged: string[];

beforeEach(async () => {
    keychain.available = true;
    logged = [];
    userData = await mkdtemp(join(tmpdir(), 'mandor-script-variables-'));
});

afterEach(async () => {
    await writesSettled();
    await rm(userData, { recursive: true, maxRetries: 10, force: true });
});

/** The values of one more run of the app over the same folder, what it kept already back. */
async function run() {
    const variables = keptScriptVariables(userData, {
        log: (_level, message) => logged.push(message),
    });

    await variables.opened;

    return variables;
}

type Variables = Awaited<ReturnType<typeof run>>;

function set(variables: Variables, place: typeof NONE | typeof HERE, name: string, value: string) {
    return variables.apply(place, variables.generation(place), [{ name, value }]);
}

function file(): string {
    return join(userData, 'script-variables.json');
}

async function onDisk(): Promise<Record<string, string>> {
    return JSON.parse(await readFile(file(), 'utf8').catch(() => '{}')) as Record<string, string>;
}

describe('what scripts set, from one run of the app to the next', () => {
    it('comes back in its place, and no value of it is in clear on disk', async () => {
        const first = await run();

        set(first, HERE, 'token', 'tok_abcdef');
        set(first, NONE, 'page', '7');
        await writesSettled();

        expect(await readFile(file(), 'utf8')).not.toContain('tok_abcdef');

        const second = await run();

        expect(second.values(HERE)).toEqual({ token: 'tok_abcdef' });
        expect(second.values(NONE)).toEqual({ page: '7' });
        expect(second.values(OTHER)).toEqual({});
    });

    it('is not written again when a script sets the value that was there', async () => {
        const variables = await run();

        set(variables, HERE, 'page', '7');
        await writesSettled();
        await rm(file());
        set(variables, HERE, 'page', '7');
        await writesSettled();

        expect(await onDisk()).toEqual({});
    });

    it('refuses what does not fit, or comes late, as the memory does', async () => {
        const variables = await run();
        const started = variables.generation(HERE);

        variables.clear(HERE);

        expect(variables.apply(HERE, started, [{ name: 'a', value: '1' }])).toBe('stale');
        expect(set(variables, HERE, 'a', 'x'.repeat(3 * 1024 * 1024))).toBe('full');
        expect(variables.values(HERE)).toEqual({});
    });

    it.each([
        ['an environment', HERE, [NONE, OTHER]],
        ['a workspace', { origin: 'local', workspaceId: 'ws' }, [OTHER]],
        ['an origin', { origin: 'local' }, []],
    ])('goes for good when %s is cleared, and nothing beside it', async (_, area, left) => {
        const first = await run();

        for (const place of [HERE, NONE, OTHER]) {
            set(first, place, 'a', '1');
        }

        await writesSettled();
        first.clear(area);
        await writesSettled();

        const second = await run();
        const held = [HERE, NONE, OTHER].filter((place) => 'a' in second.values(place));

        expect(held).toEqual(left);
    });

    it('keeps what a script set after a clear, though both reach the disk together', async () => {
        const first = await run();

        set(first, HERE, 'a', '1');
        first.clear({ origin: 'local' });
        set(first, HERE, 'b', '2');
        await writesSettled();

        expect((await run()).values(HERE)).toEqual({ b: '2' });
    });

    it('goes one name at a time when it is dropped, and all of it when it is forgotten', async () => {
        const first = await run();

        set(first, HERE, 'a', '1');
        set(first, HERE, 'b', '2');
        await writesSettled();
        first.drop(HERE, ['a']);
        await writesSettled();

        expect((await run()).values(HERE)).toEqual({ b: '2' });

        first.forget();
        await writesSettled();

        expect(await onDisk()).toEqual({});
    });

    /** The window may already be working while the keychain asks the person to open it. */
    it('does not bring back a name dropped before the file was open', async () => {
        const first = await run();

        set(first, HERE, 'a', '1');
        set(first, HERE, 'b', '2');
        await writesSettled();

        const second = keptScriptVariables(userData, { log: () => undefined });

        second.drop(HERE, ['a']);
        await second.opened;
        await writesSettled();

        expect(second.values(HERE)).toEqual({ b: '2' });
        expect((await run()).values(HERE)).toEqual({ b: '2' });
    });
});

describe('a machine that cannot open or keep what scripts set', () => {
    it('holds it in memory without a keychain, and leaves nothing on disk', async () => {
        keychain.available = false;

        const variables = await run();

        set(variables, HERE, 'token', 'tok_abcdef');
        await writesSettled();

        expect(variables.values(HERE)).toEqual({ token: 'tok_abcdef' });
        expect(await onDisk()).toEqual({});
    });

    it('leaves a place it cannot open as it is, until something changes it', async () => {
        const sealed = Buffer.from('of another machine').toString('base64');
        const key = JSON.stringify(['local', 'ws', 'dev']);

        await writeFile(file(), JSON.stringify({ [key]: sealed }));

        const variables = await run();

        expect(variables.values(HERE)).toEqual({});
        set(variables, OTHER, 'a', '1');
        // An edit of the environment that touches no value lets go of no name.
        variables.drop(HERE, []);
        await writesSettled();
        expect((await onDisk())[key]).toBe(sealed);

        set(variables, HERE, 'a', '2');
        await writesSettled();
        expect((await onDisk())[key]).not.toBe(sealed);
        expect((await run()).values(HERE)).toEqual({ a: '2' });
    });

    it.each(['not json', '["a"]'])('starts with nothing from a file that says %s', async (text) => {
        await writeFile(file(), text);

        expect((await run()).values(HERE)).toEqual({});
        expect(logged).toEqual([]);
    });

    it('says in the log that the file could not be written, and writes it with the next change', async () => {
        const variables = await run();

        await rm(userData, { recursive: true, maxRetries: 10 });
        await writeFile(userData, 'a file where the folder was');
        set(variables, HERE, 'a', '1');
        await writesSettled();
        expect(logged).toEqual([expect.stringMatching(/^what scripts set could not be kept/u)]);

        await rm(userData);
        await mkdir(userData);
        set(variables, OTHER, 'b', '2');
        await writesSettled();

        const second = await run();

        expect(second.values(HERE)).toEqual({ a: '1' });
        expect(second.values(OTHER)).toEqual({ b: '2' });
    });
});
