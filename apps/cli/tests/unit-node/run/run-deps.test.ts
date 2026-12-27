import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { type CollectionRunEvent, rememberSessionSecrets } from '@mandor/runner';
import { describe, expect, it } from 'vitest';

import { type RunHooks, runDeps } from '../../../src/run/run-deps.js';
import { SECRET } from '../support/runs.js';
import { testIo } from '../support/test-io.js';

const CERT = fileURLToPath(new URL('../support/tls/cert.pem', import.meta.url));

/** A run whose events nobody draws, with no line to step aside and no authority added. */
function hooks(fields: Partial<RunHooks> = {}): RunHooks {
    return {
        onEvent: () => {
            // Nothing draws the run.
        },
        interrupt: () => {
            // Nothing is drawn in place.
        },
        caPaths: [],
        host: { chosen: null, available: [], choose: 'pass --env', hand: 'pass it with --var' },
        ...fields,
    };
}

describe('what a run of the CLI is handed', () => {
    /** Writing `mandor run` is the consent its scripts need: nothing is left to approve. */
    it('approves every script and keeps them on', async () => {
        const deps = runDeps(testIo([]).io, hooks());

        await expect(deps.scripts.approvals.isApproved('any')).resolves.toBe(true);
        expect(deps.scripts.scriptsSwitch.enabled()).toBe(true);
    });

    it('writes what the run logs on stderr, every secret hidden', () => {
        const { io, out, err } = testIo([]);
        const deps = runDeps(io, hooks());

        rememberSessionSecrets([SECRET]);
        deps.logger.log('error', `boom ${SECRET}`);
        deps.logger.log('warn', 'slow');
        deps.warn?.('careful');

        expect(err.text()).toBe('error: boom [redacted]\nwarning: slow\nwarning: careful\n');
        expect(err.tones).toContainEqual(['yellow', 'warning']);
        expect(out.text()).toBe('');
    });

    /** A script of a folder that fails on each of its five hundred requests is told once. */
    it('tells each warning once a run, however many requests repeat it', () => {
        const { io, err } = testIo([]);
        const told: string[] = [];
        const deps = runDeps(io, hooks({ interrupt: () => told.push('interrupt') }));

        deps.logger.log('error', 'trapped');
        deps.logger.log('error', 'trapped');
        deps.warn?.('cookies: not kept');
        deps.warn?.('cookies: not kept');
        deps.logger.log('warn', 'trapped');

        expect(err.text()).toBe('error: trapped\nwarning: cookies: not kept\nwarning: trapped\n');
        expect(told).toHaveLength(3);
    });

    /** A line drawn in place would run into the warning: it is erased before the warning starts. */
    it('steps the line in flight aside before each warning it writes', () => {
        const { io, err } = testIo([]);
        const told: string[] = [];
        const deps = runDeps(
            io,
            hooks({
                interrupt: () => {
                    told.push(`interrupt after ${String(err.text().length)}`);
                },
            }),
        );

        deps.logger.log('warn', 'slow');
        deps.warn?.('careful');

        expect(told).toEqual(['interrupt after 0', 'interrupt after 14']);
    });

    it('hands each event of the run on', () => {
        const events: CollectionRunEvent[] = [];
        const deps = runDeps(testIo([]).io, hooks({ onEvent: (event) => events.push(event) }));
        const event: CollectionRunEvent = {
            kind: 'started',
            id: 'a',
            name: 'A',
            trail: ['A'],
            method: 'GET',
            index: 0,
            total: 1,
        };

        deps.onEvent(event);

        expect(events).toEqual([event]);
    });

    /** The app keeps its proxy password in its keychain: a terminal is reached as its variables say. */
    it('reaches the network through the proxy the process names', async () => {
        const { io } = testIo([], { env: { HTTPS_PROXY: 'http://proxy.test:3128' } });
        const deps = runDeps(io, hooks());

        await expect(deps.networkFor('https://api.test/v1')).resolves.toMatchObject({
            proxy: { url: expect.stringContaining('proxy.test:3128') as unknown },
        });
        await expect(
            runDeps(testIo([]).io, hooks()).networkFor('https://api.test/v1'),
        ).resolves.not.toHaveProperty('proxy');
    });

    it('trusts the authorities of --cacert beside the bundled ones, and none added without it', async () => {
        const deps = runDeps(testIo([]).io, hooks({ caPaths: [CERT] }));
        const network = await deps.networkFor('https://localhost/v1');
        const bare = await runDeps(testIo([]).io, hooks()).networkFor('https://localhost/v1');

        expect(network.tls.ca).toContain(readFileSync(CERT, 'utf8'));
        expect(network.tls.ca).toContain('-----BEGIN CERTIFICATE-----');
        expect(bare.tls).not.toHaveProperty('ca');
    });
});
