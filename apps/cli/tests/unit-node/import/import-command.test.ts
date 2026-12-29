import { execFileSync } from 'node:child_process';
import { readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { collectionDir, readItem, writeItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { EXIT_CODE } from '../../../src/cli/exit-code.js';
import { runMandor } from '../../../src/cli/run-mandor.js';
import { IMPORT_USAGE } from '../../../src/cli/usage.js';
import { type CliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { SHOP_OPENAPI, SHOP_OPENAPI_NEXT } from '../support/shop-openapi.js';
import { type TestIo, testIo } from '../support/test-io.js';

let fixture: CliFixture;
let spec: string;

function mandor(...argv: string[]): TestIo {
    return testIo(argv, { appData: fixture.appData });
}

async function run(...argv: string[]): Promise<TestIo & { code: number }> {
    const ran = mandor(...argv);

    return { ...ran, code: await runMandor(ran.io) };
}

/** What `mandor ls` shows of the workspace of Request. */
async function listed(): Promise<string> {
    const { out } = await run('ls', 'Payments');

    return out.text();
}

function git(...args: string[]): string {
    return execFileSync('git', args, { cwd: fixture.root, encoding: 'utf8' }).trim();
}

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    spec = join(dirname(fixture.root), 'shop.yaml');

    await writeFile(spec, SHOP_OPENAPI);
});

afterEach(async () => {
    await fixture.stop();
});

describe('mandor import', () => {
    /** Ctrl+C before the import wrote anything: nothing is written, and it says it was cancelled. */
    it('writes nothing and exits as cancelled when it was cut before it wrote', async () => {
        const commits = git('rev-list', '--count', 'HEAD');
        const ran = testIo(['import', spec, '--workspace', 'Payments'], {
            appData: fixture.appData,
            signal: AbortSignal.abort(),
        });

        expect(await runMandor(ran.io)).toBe(EXIT_CODE.cancelled);
        expect(ran.err.text()).toBe('Cancelled: nothing was written.\n');
        expect(await listed()).not.toMatch(/List orders/);
        expect(git('rev-list', '--count', 'HEAD')).toBe(commits);
    });

    it('imports a document into a workspace named as the app shows it, and saves it', async () => {
        const { code, out } = await run('import', spec, '--workspace', 'Payments');

        expect(code).toBe(0);
        expect(out.text()).toMatch(
            /^Imported "Shop" \(OpenAPI\) into Payments \(Request\) · Local\n/,
        );
        expect(await listed()).toMatch(/GET +List orders/);
        expect(git('log', '-1', '--format=%s')).toContain('import document');
        expect(git('status', '--porcelain')).toBe('');
    });

    /** Again, the same document updates what it wrote; what it dropped stays until --prune. */
    it('keeps what the document dropped, until --prune removes it', async () => {
        await run('import', spec, '--workspace', 'Payments');
        await writeFile(spec, SHOP_OPENAPI_NEXT);

        const kept = await run('import', spec, '--workspace', 'Payments');

        expect(kept.out.text()).toContain('no longer in the document: --prune removes it');
        expect(kept.out.text()).toMatch(/GET List orders +no longer/);
        expect(await listed()).toMatch(/GET +List orders/);
        expect(await listed()).toMatch(/POST +Create order/);

        const pruned = await run('import', spec, '--workspace', 'Payments', '--prune');

        expect(pruned.code).toBe(0);
        expect(await listed()).not.toContain('List orders');
    });

    /** Importing the same document again is no work: nothing is counted as updated, nothing saved. */
    it('says the same document again changed nothing, and saves nothing', async () => {
        await run('import', spec, '--workspace', 'Payments');

        const commits = git('rev-list', '--count', 'HEAD');
        const again = await run('import', spec, '--workspace', 'Payments');

        expect(again.code).toBe(0);
        expect(again.out.text()).toContain('  0 added · 0 updated · 0 removed · 2 unchanged\n');
        expect(git('rev-list', '--count', 'HEAD')).toBe(commits);
        expect(git('status', '--porcelain')).toBe('');
    });

    it('tells each entry of the same document again as unchanged with --json', async () => {
        await run('import', spec, '--workspace', 'Payments');

        const { code, out } = await run('import', spec, '--workspace', 'Payments', '--json');
        const report: unknown = JSON.parse(out.text());

        expect(code).toBe(0);
        expect(report).toMatchObject({
            committed: false,
            entries: [
                { class: 'update', place: 'collection', outcome: 'unchanged' },
                { class: 'update', place: 'item', outcome: 'unchanged' },
            ],
        });
    });

    it('counts as updated only what the document changed, and the rest as unchanged', async () => {
        await run('import', spec, '--workspace', 'Payments');
        await writeFile(spec, SHOP_OPENAPI.replace('List orders', 'List all orders'));

        const again = await run('import', spec, '--workspace', 'Payments');

        expect(again.code).toBe(0);
        expect(again.out.text()).toContain('  0 added · 1 updated · 0 removed · 1 unchanged\n');
        expect(await listed()).toMatch(/GET +List all orders/);
        expect(git('status', '--porcelain')).toBe('');
    });

    it('says the same document again changed nothing on a dry run too, and writes nothing', async () => {
        await run('import', spec, '--workspace', 'Payments');

        const commits = git('rev-list', '--count', 'HEAD');
        const dry = await run('import', spec, '--workspace', 'Payments', '--dry-run');

        expect(dry.out.text()).toContain('  0 added · 0 updated · 0 removed · 2 unchanged\n');
        expect(git('rev-list', '--count', 'HEAD')).toBe(commits);
    });

    /** The route of the item a document wrote, found as the disk holds it. */
    async function routeOf(name: string): Promise<string> {
        const files = await readdir(collectionDir(fixture.root, WORKSPACE), { recursive: true });

        for (const file of files.filter((each) => each.endsWith('.yaml'))) {
            const route = file.replaceAll('\\', '/').replace(/\.yaml$/u, '');
            const item = await readItem(fixture.root, WORKSPACE, route).catch(() => null);

            if (item?.name === name) {
                return route;
            }
        }

        throw new Error(`no item named ${name}`);
    }

    /** --prune is a person's word for "what the document dropped", not for what they changed. */
    it('never prunes what a person edited since, even with --prune', async () => {
        await run('import', spec, '--workspace', 'Payments');

        const route = await routeOf('List orders');
        const written = await readItem(fixture.root, WORKSPACE, route);

        await writeItem(fixture.root, WORKSPACE, route, {
            ...written,
            body: { ...written.body, method: 'HEAD' },
        });
        await writeFile(spec, SHOP_OPENAPI_NEXT);

        const kept = await run('import', spec, '--workspace', 'Payments', '--prune');

        expect(kept.out.text()).toContain('edited since it was last imported');
        expect(await readItem(fixture.root, WORKSPACE, route)).toMatchObject({
            body: { method: 'HEAD' },
        });
        expect(await listed()).toMatch(/POST +Create order/);
    });

    it('tells what it would do with --dry-run, and writes nothing', async () => {
        const { code, out } = await run('import', spec, '--workspace', 'payments', '--dry-run');

        expect(code).toBe(0);
        expect(out.text()).toContain('Would import "Shop"');
        expect(await listed()).not.toContain('List orders');
        expect(git('status', '--porcelain')).toBe('');
    });

    it('prints what it did as one JSON document with --json', async () => {
        const { out } = await run('import', spec, '--workspace', 'Payments', '--json');
        const report: unknown = JSON.parse(out.text());

        expect(report).toMatchObject({
            document: 'Shop',
            format: 'OpenAPI',
            workspace: { id: 'payments', name: 'Payments', app: 'request', origin: 'Local' },
            dryRun: false,
            committed: true,
        });
    });

    /** Git in a folder handed with --repo is the job's: the CLI writes and commits nothing. */
    it('writes into a folder handed with --repo and leaves its git alone', async () => {
        const { code } = await run(
            'import',
            spec,
            '--workspace',
            'Payments',
            '--repo',
            fixture.root,
        );

        expect(code).toBe(0);
        expect(git('status', '--porcelain')).toContain('workspaces/');
    });

    it('refuses a document the app of the workspace does not import', async () => {
        const { code, err } = await run('import', spec, '--workspace', 'Chat');

        expect(code).toBe(2);
        expect(err.text()).toContain('Mandor Realtime imports none of this. It imports AsyncAPI.');
    });

    it('prints its help with --help', async () => {
        const { code, out } = await run('import', '--help');

        expect(code).toBe(0);
        expect(out.text()).toBe(IMPORT_USAGE);
    });
});
