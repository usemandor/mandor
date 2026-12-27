import { createEnvironment, type Variable } from '@mandor/schema';
import { writeEnvironment, writeGlobals } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';
import { SECRET } from '../support/runs.js';
import { startStranger } from '../support/stranger.js';

let fixture: CliFixture;
let session: McpSession;

function variable(name: string, value: string, secret = false): Variable {
    return { name, value, enabled: true, secret };
}

beforeEach(async () => {
    fixture = await startCliFixture();
    await writeGlobals(fixture.root, { variables: [variable('region', '', true)] });
    await writeEnvironment(
        fixture.root,
        WORKSPACE,
        createEnvironment({
            id: 'local',
            name: 'Local',
            variables: [
                variable('baseUrl', fixture.origin),
                variable('region', 'from-environment'),
            ],
        }),
    );
    await fixture.file('orders/collection.yaml', 'name: Orders\norder: [me]\n');
    await fixture.request('orders/me', { name: 'Me', url: '{{baseUrl}}/me?region={{region}}' });
    session = await startMcpSession(fixture.appData, { allow: { execute: true } });
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

/** The name is secret in the globals and plain in the environment, which outranks them. */
describe('a value the agent hands for a name secret below a plain one', () => {
    it('is the one sent, and reads redacted', async () => {
        const answer = await session.call('send_request', {
            id: 'payments/orders/me',
            variables: { region: SECRET },
        });

        expect(fixture.received.map(({ url }) => url)).toEqual([`/me?region=${SECRET}`]);
        expect(answer.text).not.toContain(SECRET);
    });

    /** An agent is no person: a value of its that moves the request takes no secret along. */
    it('stays home when the agent moves the destination too', async () => {
        const evil = await startStranger();

        try {
            await session.call('send_request', {
                id: 'payments/orders/me',
                variables: { baseUrl: evil.origin, region: SECRET },
            });

            expect(evil.taken.map(({ url }) => decodeURIComponent(url))).toEqual([
                '/me?region={{region}}',
            ]);
        } finally {
            await evil.stop();
        }
    });
});
