import { access } from 'node:fs/promises';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import { sendOptions } from '../../../src/send/send-options.js';
import { sendPlace } from '../../../src/send/send-place.js';
import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { testIo } from '../support/test-io.js';

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
});

afterEach(() => fixture.stop());

function placed(args: readonly string[]) {
    const { io } = testIo(['send', ...args], { appData: fixture.appData });

    return sendPlace(io, sendOptions(args));
}

describe('where a loose send resolves', () => {
    it('is the workspace it names, with the environment asked for', async () => {
        const where = await placed(['--workspace', 'Payments', '--env', 'Local', 'x']);

        expect(where.workspaceId).toBe(WORKSPACE);
        expect(where.environmentId).toEqual(expect.any(String));
        expect(where.place.root).toBe(fixture.root);
    });

    it('is an empty folder that is dropped when it names none', async () => {
        const where = await placed(['x']);

        await expect(access(where.place.root)).resolves.toBeUndefined();
        await where.drop();
        await expect(access(where.place.root)).rejects.toThrow(/ENOENT/u);
    });

    it('takes no environment without a workspace', async () => {
        await expect(placed(['--env', 'Local', 'x'])).rejects.toThrow(UsageError);
    });
});
