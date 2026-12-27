// The progress `mandor tool` writes while a run goes: `tool-progress.ts`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { EXIT_CODE } from '../../../src/cli/exit-code.js';
import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';
import { captured } from '../support/test-io.js';
import { runTool } from '../support/tool-run.js';

const RUN = ['run_collection', '{"id":"payments/orders"}', '--allow-execute'];

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
});

afterEach(async () => {
    await fixture.stop();
});

describe('how far a run is, told by mandor tool', () => {
    it('goes to stderr at a terminal, a line a request, the answer alone on stdout', async () => {
        const err = captured({ live: true });
        const run = await runTool(fixture.appData, RUN, { err });

        expect(run.code).toBe(EXIT_CODE.passed);
        expect(JSON.parse(run.out)).toMatchObject({ passed: true });
        expect(err.text()).toBe('1/2  Create: passed\n2/2  List: passed\n');
    });

    it.each([
        ['with --json', ['--json'], true],
        ['where stderr is no terminal', [], false],
    ])('is not written %s', async (_case, flags, live) => {
        const err = captured({ live });
        const run = await runTool(fixture.appData, [...RUN, ...flags], { err });

        expect(run.code).toBe(EXIT_CODE.passed);
        expect(err.text()).toBe('');
    });
});
