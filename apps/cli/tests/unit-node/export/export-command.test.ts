import { appendFile, mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { EXIT_CODE } from '../../../src/cli/exit-code.js';
import { runMandor } from '../../../src/cli/run-mandor.js';
import { EXPORT_USAGE } from '../../../src/export/export-usage.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { seedChat, seedExportable } from '../support/export-seed.js';
import { type TestIo, testIo } from '../support/test-io.js';

let fixture: CliFixture;
let dir: string;

beforeEach(async () => {
    fixture = await startCliFixture();
    dir = await mkdtemp(join(tmpdir(), 'mandor-export-'));
    await seedExportable(fixture);
    await seedChat(fixture);
});

afterEach(async () => {
    await fixture.stop();
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

async function run(...argv: string[]): Promise<TestIo & { code: number }> {
    const ran = testIo(['export', ...argv], { appData: fixture.appData });

    return { ...ran, code: await runMandor(ran.io) };
}

/** The seed writes a script and an `Authorization` header by hand, which OpenAPI does not take. */
const SEED_LEFT =
    /^Written without its scripts: Orders\/[^\n]+\nWritten without some of its headers: Orders\/[^\n]*List\. [^\n]+\n/u;

function besidesTheSeed(err: TestIo['err']): string {
    expect(err.text()).toMatch(SEED_LEFT);

    return err.text().replace(SEED_LEFT, '');
}

describe('mandor export', () => {
    it('prints the document on stdout and nothing else, so it can be piped', async () => {
        const { code, out, err } = await run('Payments/Orders', '--format', 'openapi');

        expect(code).toBe(EXIT_CODE.passed);
        expect(out.text()).toMatch(/^openapi: /u);
        expect(out.text()).toContain('/orders/list');
        expect(besidesTheSeed(err)).toBe('');
    });

    it('tells on stderr the connections a collection of Realtime went without, and exits 0', async () => {
        const { code, out, err } = await run('Chat/Events', '--format', 'asyncapi');

        expect(code).toBe(EXIT_CODE.passed);
        expect(out.text()).not.toContain('chat.test');
        expect(err.text()).toContain('Connections of the workspace left out: Live.');
        expect(err.text()).toContain('--connection');
    });

    it('tells on stderr what left as text or stayed written, and what would do', async () => {
        await fixture.request('orders/size', {
            name: 'Size',
            method: 'POST',
            url: '{{baseUrl}}/size',
            headers: [{ key: 'X-Id', value: '{{$uuid}}', enabled: true }],
            body: { type: 'json', content: '{"size": {{pageSize}}}' },
        });

        const kept = await run('Payments/Orders', '--format', 'openapi');
        const resolved = await run(
            'Payments/Orders',
            '--format',
            'openapi',
            '--variables',
            'resolve',
        );

        expect(kept.err.text()).toContain('Orders/Size');
        expect(kept.err.text()).toContain('--variables resolve');
        expect(resolved.err.text()).toContain('made anew on every send: $uuid');
    });

    it('tells on stderr what its examples still show as a variable, and still exits 0', async () => {
        await fixture.request('orders/size', {
            name: 'Size',
            url: '{{baseUrl}}/size',
            headers: [{ key: 'X-Branch', value: '{{branch}}', enabled: true }],
        });

        const { code, err } = await run('Payments/Orders', '--format', 'openapi');

        expect(code).toBe(EXIT_CODE.passed);
        expect(err.text()).toContain(
            'Shown in examples as written: {{branch}}, in GET /size. Give the field an example in its schema, or use --variables resolve.\n',
        );
    });

    it('names on stderr what did not fit in the document, and why, and exits as before', async () => {
        await fixture.file('users/collection.yaml', 'name: Users\n');
        await fixture.request('users/health', { name: 'Health', url: 'http://users.test/health' });
        await fixture.file('roles/collection.yaml', 'name: Roles\n');
        await fixture.request('roles/health', { name: 'Alive', url: 'http://roles.test/health' });

        const { code, out, err } = await run('Payments', '--format', 'openapi');

        expect(code).toBe(EXIT_CODE.passed);
        expect(out.text().match(/^ {2}\/health:$/gmu)).toHaveLength(1);
        expect(err.text()).toMatch(
            /^Not written: (?:Users\/GET Health|Roles\/GET Alive)\. OpenAPI writes one operation for each method and address/mu,
        );
    });

    it('names on stderr the request that loses an operationId another has', async () => {
        const repeated = [
            'kind: request',
            'name: Twice',
            'url: http://users.test/twice',
            'operationId: listOrders',
            '',
        ];

        await fixture.file('users/collection.yaml', 'name: Users\n');
        await fixture.file('users/one.yaml', repeated.join('\n'));
        await fixture.file(
            'users/two.yaml',
            repeated.join('\n').replace('/twice', '/again').replace('Twice', 'Again'),
        );

        const { err } = await run('Payments', '--format', 'openapi');

        expect(err.text()).toMatch(
            /^Written with an operationId from its route: Users\/(?:Twice|Again)\. /mu,
        );
    });

    it('writes the file --out names, and tells on stderr where it went', async () => {
        const file = join(dir, 'contracts', 'orders.yaml');
        const { code, out, err } = await run(
            'Payments/Orders',
            '--format',
            'openapi',
            '--out',
            file,
        );

        expect(code).toBe(EXIT_CODE.passed);
        expect(out.text()).toBe('');
        expect(besidesTheSeed(err)).toBe(`Wrote ${file}\n`);
        expect(await readFile(file, 'utf8')).toContain('/orders/list');
    });

    it('names the place by its id, as "mandor ls" prints it', async () => {
        const { code, out } = await run('--id', 'payments/orders/public', '--format', 'postman');

        expect(code).toBe(EXIT_CODE.passed);
        expect(out.text()).toContain('List');
        expect(out.text()).not.toContain('Create');
    });

    it('takes a workspace of Realtime whole, in the file of Mandor', async () => {
        const { code, out } = await run('Chat', '--format', 'mandor');

        expect(code).toBe(EXIT_CODE.passed);
        expect(out.text()).toContain('Join');
        expect(out.text()).toContain('Live');
    });

    it('reads a folder handed with --repo, as a CI job has no origins', async () => {
        const ran = testIo(['export', 'Payments', '--format', 'openapi', '--repo', fixture.root], {
            appData: dir,
        });

        expect(await runMandor(ran.io)).toBe(EXIT_CODE.passed);
        expect(ran.out.text()).toContain('/orders/list');
    });

    it('exits 2 for a format the app does not write, and writes nothing', async () => {
        const file = join(dir, 'har.json');
        const { code, out, err } = await run('Payments', '--format', 'har', '--out', file);

        expect(code).toBe(EXIT_CODE.usage);
        expect(out.text()).toBe('');
        expect(err.text()).toContain('Mandor Request writes no "har".');
        await expect(readFile(file)).rejects.toThrow();
    });

    it('exits 2 for an address that reaches nothing', async () => {
        const { code, err } = await run('Payments/Nope', '--format', 'openapi');

        expect(code).toBe(EXIT_CODE.usage);
        expect(err.text()).toContain('Nothing matches "Payments/Nope".');
    });

    it('exits 2 when no format, or no address, is written', async () => {
        const noFormat = await run('Payments');
        const noAddress = await run('--format', 'openapi');

        expect(noFormat.code).toBe(EXIT_CODE.usage);
        expect(noFormat.err.text()).toContain('--format');
        expect(noAddress.code).toBe(EXIT_CODE.usage);
        expect(noAddress.err.text()).toContain('Name what to export: an address, or --id.');
    });

    it('writes nothing and exits as cancelled when it was cut before it wrote', async () => {
        const file = join(dir, 'cut.yaml');
        const ran = testIo(['export', 'Payments', '--format', 'openapi', '--out', file], {
            appData: fixture.appData,
            signal: AbortSignal.abort(),
        });

        expect(await runMandor(ran.io)).toBe(EXIT_CODE.cancelled);
        await expect(readFile(file)).rejects.toThrow();
    });

    it('with --check passes when the file is what the workspace exports now', async () => {
        const file = join(dir, 'orders.yaml');

        await run('Payments/Orders', '--format', 'openapi', '--out', file);

        const { code, out, err } = await run(
            'Payments/Orders',
            '--format',
            'openapi',
            '--out',
            file,
            '--check',
        );

        expect(code).toBe(EXIT_CODE.passed);
        expect(out.text()).toBe('');
        expect(besidesTheSeed(err)).toBe('');
    });

    it('with --check fails, naming the file, after a request was edited, and writes nothing', async () => {
        const file = join(dir, 'orders.yaml');
        const ask = ['Payments/Orders', '--format', 'openapi', '--out', file];

        await run(...ask);
        await fixture.request('orders/create', {
            name: 'Create',
            method: 'POST',
            url: '{{baseUrl}}/orders/new',
        });

        const before = await readFile(file, 'utf8');
        const { code, err } = await run(...ask, '--check');

        expect(code).toBe(EXIT_CODE.failed);
        expect(besidesTheSeed(err)).toBe(`${file} is not what the workspace exports now\n`);
        expect(await readFile(file, 'utf8')).toBe(before);
    });

    it('with --check fails when the file is not there, and does not make it', async () => {
        const file = join(dir, 'later.yaml');
        const { code, err } = await run(
            'Payments',
            '--format',
            'openapi',
            '--out',
            file,
            '--check',
        );

        expect(code).toBe(EXIT_CODE.failed);
        expect(err.text()).toContain('later.yaml is not there: the same command without --check');
        await expect(stat(file)).rejects.toThrow();
    });

    it('with --check checks every file of a folder, as a format that writes several does', async () => {
        const folder = join(dir, 'bruno');
        const ask = ['Payments', '--format', 'bruno', '--out', folder];

        await run(...ask);

        const intact = await run(...ask, '--check');
        const [first = ''] = await readdir(folder, { recursive: true, withFileTypes: true }).then(
            (entries) =>
                entries
                    .filter((entry) => entry.isFile())
                    .map((entry) => join(entry.parentPath, entry.name)),
        );

        await appendFile(first, '\n');

        const stale = await run(...ask, '--check');

        expect(intact.code).toBe(EXIT_CODE.passed);
        expect(stale.code).toBe(EXIT_CODE.failed);
        expect(stale.err.text()).toBe(`${first} is not what the workspace exports now\n`);
    });

    it('exits 2 with --check and no --out, or with --out -, as there is nothing to compare with', async () => {
        const bare = await run('Payments', '--format', 'openapi', '--check');
        const dash = await run('Payments', '--format', 'openapi', '--out', '-', '--check');

        expect(bare.code).toBe(EXIT_CODE.usage);
        expect(bare.err.text()).toContain('--check compares with the file --out names');
        expect(dash.code).toBe(EXIT_CODE.usage);
    });

    it('prints its help with --help, with no format asked', async () => {
        const { code, out } = await run('--help');

        expect(code).toBe(EXIT_CODE.passed);
        expect(out.text()).toBe(EXPORT_USAGE);
    });
});
