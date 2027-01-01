import { Agent, get, type IncomingMessage } from 'node:http';

import { afterEach, describe, expect, it } from 'vitest';

import { preparedAgentOf } from '../../src/client/prepared-agent-of.js';
import { RedirectedError } from '../../src/client/redirected-error.js';
import { stopRedirect } from '../../src/client/stop-redirect.js';
import type { Closable } from '../support/network-servers.js';
import { startRedirectingServer } from '../support/redirecting-server.js';

const opened: Closable[] = [];

afterEach(async () => {
    await Promise.all(opened.splice(0).map((server) => server.close()));
});

/** What one GET through an agent that stops redirects ends with: a status, or the error. */
async function fetched(status: number): Promise<{ told: RedirectedError[]; ended: unknown }> {
    const server = await startRedirectingServer({ status, location: () => '/elsewhere' });
    const told: RedirectedError[] = [];
    const agent = preparedAgentOf(new Agent(), (request) => {
        stopRedirect(request, (refusal) => {
            told.push(refusal);
        });
    });

    opened.push(server);

    const ended = await new Promise((resolve) => {
        get(server.url, { agent }, (response: IncomingMessage) => {
            response.resume();
            resolve(response.statusCode);
        }).on('error', resolve);
    });

    return { told, ended };
}

describe('a request that is not to be followed (stop-redirect)', () => {
    it('fails in the place of the redirect, telling the answer', async () => {
        const { told, ended } = await fetched(302);

        expect(ended).toBeInstanceOf(RedirectedError);
        expect(told).toEqual([ended]);
        expect(told[0]).toMatchObject({
            reason: 'redirected',
            answer: expect.stringMatching(/^HTTP 302 Found[^]*Location: \/elsewhere/u) as string,
        });
    });

    it.each([200, 304, 404])('hands any other answer on as it came: %i', async (status) => {
        const { told, ended } = await fetched(status);

        expect(ended).toBe(status);
        expect(told).toEqual([]);
    });
});
