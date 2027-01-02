import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EXIT_CODE } from '../../../src/cli/exit-code.js';
import { runMandor } from '../../../src/cli/run-mandor.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { testIo } from '../support/test-io.js';

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
});

afterEach(() => fixture.stop());

describe('mandor send: an answer of events', () => {
    it('writes the head and each event as it came, and the time after them', async () => {
        const run = testIo(['send', `${fixture.origin}/events`], { appData: fixture.appData });

        await expect(runMandor(run.io)).resolves.toBe(EXIT_CODE.passed);
        expect(run.out.text()).toMatch(
            /^200 OK\ncontent-type: text\/event-stream\n(.+\n)*\ndata: one\n\nevent: tick\ndata: two none\n\n\d+ ms/u,
        );
        expect(run.out.text().match(/data: one/gu)).toHaveLength(1);
        expect(run.err.text()).toBe('');
    });

    it('keeps one document for a program, with the stream in its body', async () => {
        const args = ['send', '--json', `${fixture.origin}/events`];
        const run = testIo(args, { appData: fixture.appData });

        await expect(runMandor(run.io)).resolves.toBe(EXIT_CODE.passed);
        expect(JSON.parse(run.out.text())).toMatchObject({
            body: { text: 'data: one\n\nevent: tick\ndata: two none\n\n' },
            error: null,
        });
    });

    it('ends with no failure told when Ctrl+C cuts a stream that never ends', async () => {
        const stop = new AbortController();
        const run = testIo(['send', `${fixture.origin}/events/open`], {
            appData: fixture.appData,
            signal: stop.signal,
        });
        const ended = runMandor(run.io);

        await vi.waitFor(() => {
            expect(run.out.text()).toContain('data: two');
        });
        stop.abort();

        await expect(ended).resolves.toBe(EXIT_CODE.cancelled);
        expect(run.err.text()).toBe('');
    });

    /** As in curl, `--max-time` is how long the whole exchange may take. */
    it('ends a stream at the --max-time it was given', async () => {
        const args = ['send', `curl --max-time 1 ${fixture.origin}/events/open`];
        const run = testIo(args, { appData: fixture.appData });

        await expect(runMandor(run.io)).resolves.toBe(EXIT_CODE.failed);
        expect(run.out.text()).toContain('data: two');
    });

    it('hides a secret the server writes back, as it arrives', async () => {
        const env = { MANDOR_VAR_TOKEN: 'tok_secret_of_stream' };
        const args = ['send', '--workspace', 'Payments', '{{baseUrl}}/events'];
        const run = testIo([...args, '-H', 'X-Token: {{token}}'], {
            appData: fixture.appData,
            env,
        });

        await expect(runMandor(run.io)).resolves.toBe(EXIT_CODE.passed);
        expect(run.out.text()).toContain('data: two ');
        expect(run.out.text()).not.toContain(env.MANDOR_VAR_TOKEN);
    });
});
