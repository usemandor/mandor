import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { foundOrigin, SERVES_FOLDERS } from '../../../src/repos/found-origin.js';
import type { McpContext } from '../../../src/mcp/mcp-context.js';
import { APP } from '../../../src/mcp/app-input.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { testIo } from '../support/test-io.js';

let fixture: CliFixture;

function context(over: Partial<McpContext> = {}): McpContext {
    const { io } = testIo(['mcp'], { appData: fixture.appData });

    return {
        io,
        app: null,
        repos: [],
        origin: null,
        allow: { execute: false, secretsEnv: false, scripts: false },
        ended: new AbortController().signal,
        ...over,
    };
}

beforeEach(async () => {
    fixture = await startCliFixture();
});

afterEach(async () => {
    await fixture.stop();
});

describe('the origin an agent names', () => {
    it('is the one of that app with that name', async () => {
        const found = await foundOrigin(context(), APP.parse('request'), 'Local');

        expect(found.root).toBe(fixture.root);
    });

    it('is told the names there are when none has it', async () => {
        const asked = foundOrigin(context(), 'request', 'Team');

        await expect(asked).rejects.toThrow('The origins here: Local.');
    });

    it('is none for a server of folders only', async () => {
        const asked = foundOrigin(context({ repos: [fixture.root] }), 'request', 'Local');

        await expect(asked).rejects.toThrow(SERVES_FOLDERS);
    });
});
