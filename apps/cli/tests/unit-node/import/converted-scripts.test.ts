import { dirname, join } from 'node:path';
import { readdir, readFile, writeFile } from 'node:fs/promises';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type TestIo, testIo } from '../support/test-io.js';

function script(listen: string, line: string): object {
    return { listen, script: { exec: [line] } };
}

/** A script at each level: of the collection, of a folder and of a request. */
const POSTMAN = JSON.stringify({
    info: {
        name: 'Legacy',
        schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    event: [script('prerequest', "pm.environment.set('now', Date.now());")],
    item: [
        {
            name: 'Orders',
            event: [script('test', "pm.visualizer.set('<p></p>');")],
            item: [
                {
                    name: 'Get order',
                    request: { method: 'GET', url: 'https://a.test/o' },
                    event: [script('test', "pm.test('ok', () => {});")],
                },
            ],
        },
    ],
});

let fixture: CliFixture;
let collection: string;

async function run(...argv: string[]): Promise<TestIo & { code: number }> {
    const ran = testIo(['import', collection, ...argv], { appData: fixture.appData });

    return { ...ran, code: await runMandor(ran.io) };
}

async function writtenText(): Promise<string> {
    const folder = join(fixture.root, 'workspaces');
    const listed = await readdir(folder, { recursive: true });
    const texts = await Promise.all(
        listed
            .filter((path) => path.endsWith('.yaml'))
            .map((path) => readFile(join(folder, path), 'utf8')),
    );

    return texts.join('');
}

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    collection = join(dirname(fixture.root), 'legacy.json');

    await writeFile(collection, POSTMAN);
});

afterEach(async () => {
    await fixture.stop();
});

describe('mandor import with scripts of another app', () => {
    it('brings them as they came and says which use the API of that app', async () => {
        const { code, out } = await run('--workspace', 'Payments');

        expect(code).toBe(0);
        expect(out.text()).toContain('Scripts from another app: 3.');
        expect(out.text()).toMatch(/Get order +pm\.test/);
        expect(await writtenText()).toContain('pm.environment.set');
    });

    it('converts them with --convert-scripts and names what is left to do', async () => {
        const { code, out } = await run('--workspace', 'Payments', '--convert-scripts');
        const written = await writtenText();

        expect(code).toBe(0);
        expect(out.text()).toMatch(/Left to convert by hand:\n +Orders +pm\.visualizer\.set/);
        expect(out.text()).not.toMatch(/Get order +pm\.test/);
        expect(written).toContain("mandor.variables.set('now'");
        expect(written).toContain("mandor.test('ok'");
    });

    it('finds what it converted untouched the next time', async () => {
        await run('--workspace', 'Payments', '--convert-scripts');

        const again = await run('--workspace', 'Payments', '--convert-scripts');

        expect(again.out.text()).toContain('0 added · 0 updated · 0 removed · 3 unchanged');
    });
});
