import { expect, test, type Page } from '@playwright/test';

import {
    startAckOnlyServer,
    type ScriptedServer,
} from '../../../../packages/transport-async/tests/support/graphql-scripted-server.js';
import { startGraphqlServer } from '../../../../packages/transport-async/tests/support/graphql-server.js';
import { createGraphqlConnection } from './support/first-run.js';
import { connect, framesSaying, sendComposed, writeOperation } from './support/graphql-flow.js';
import { inAnApp } from './support/in-an-app.js';

const LOST = 'Result unknown';
/** The close code of a server that restarts: not one that refuses the client, so the app retries. */
const RESTARTING = 1012;

type Frame = { type: string; query: string | undefined };

/** What a frame the server heard says: its type, and the document it asks to run when it asks. */
function frameOf(text: string): Frame {
    const parsed: unknown = JSON.parse(text);

    if (typeof parsed !== 'object' || parsed === null) {
        throw new Error('the client wrote a frame that is not an object');
    }

    const type = 'type' in parsed && typeof parsed.type === 'string' ? parsed.type : '';
    const payload = 'payload' in parsed ? parsed.payload : undefined;
    const query =
        typeof payload === 'object' &&
        payload !== null &&
        'query' in payload &&
        typeof payload.query === 'string'
            ? payload.query
            : undefined;

    return { type, query };
}

/** The documents the server was asked to run, in the order the asks arrived, whatever socket brought them. */
function askedFor(server: ScriptedServer): (string | undefined)[] {
    return server
        .received()
        .map(frameOf)
        .filter((frame) => frame.type === 'subscribe')
        .map((frame) => frame.query);
}

function greetings(server: ScriptedServer): number {
    return server.received().filter((text) => frameOf(text).type === 'connection_init').length;
}

/** Every socket the server holds goes away at once, the way a restart of the server does. */
function restart(server: ScriptedServer): void {
    for (const socket of server.clients()) {
        socket.close(RESTARTING, 'restart');
    }
}

async function expectConnected(page: Page, connection: string): Promise<void> {
    await expect(
        page
            .getByRole('tab', { name: connection })
            .getByRole('img', { exact: true, name: 'Connected' }),
    ).toBeVisible();
}

test('does not send a mutation again when the connection comes back, and says its result is unknown', async () => {
    const server = await startAckOnlyServer();

    await inAnApp(server, async (page, repoRoot) => {
        await createGraphqlConnection(page, 'Pedidos', server.url, repoRoot);
        await connect(page);

        await writeOperation(page, 'mutation Save { save }');
        await sendComposed(page);
        await expect.poll(() => askedFor(server)).toEqual(['mutation Save { save }']);

        // The server never answered it: nobody knows if it ran, and asking again could run it twice.
        restart(server);
        await expect(framesSaying(page, LOST)).toHaveCount(1);
        await expect(
            framesSaying(page, LOST).locator('[data-part="activity-mark"]'),
        ).toHaveAccessibleName('Save');
        await expect.poll(() => greetings(server)).toBe(2);
        await expectConnected(page, 'Pedidos');

        // A question sent behind it reaches the server next: had the mutation gone again, it
        // would stand in front of it, since the new socket asks for what it carries on opening.
        await writeOperation(page, 'query Marker { marker }');
        await sendComposed(page);
        await expect
            .poll(() => askedFor(server))
            .toEqual(['mutation Save { save }', 'query Marker { marker }']);
    });
});

test('asks again for a subscription when the connection comes back, and says nothing was lost', async () => {
    const server = await startGraphqlServer();

    await inAnApp(server, async (page, repoRoot) => {
        await createGraphqlConnection(page, 'Pedidos', server.url, repoRoot);
        await connect(page);

        await writeOperation(page, 'subscription Ticking { ticks }');
        await sendComposed(page);
        await expect.poll(() => server.started()).toBe(1);
        await expect(framesSaying(page, '"ticks":1')).toHaveCount(1);

        server.closeClients(RESTARTING, 'restart');
        await expect.poll(() => server.started()).toBe(2);
        await expect(framesSaying(page, '"ticks":1')).toHaveCount(2);
        await expect(framesSaying(page, LOST)).toHaveCount(0);
        await expect(page.getByRole('list', { name: 'Running operations' })).toBeVisible();
    });
});
