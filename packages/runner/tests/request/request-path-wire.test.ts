import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startSendFixture, type SendFixture } from './support/send-fixture.js';

let fixture: SendFixture;

beforeEach(async () => {
    fixture = await startSendFixture(undefined, {
        variables: [{ name: 'group', value: 'grupo%2Fapi', enabled: true, secret: false }],
    });
});

afterEach(async () => {
    await fixture.stop();
});

describe('the path parameters a server receives', () => {
    it.each([
        ['an escape the value already carries', 'grupo%2Fapi', 'grupo%2Fapi'],
        ['the value of a variable that carries an escape', '{{group}}', 'grupo%2Fapi'],
        ['a slash, which stays in its segment', 'grupo/api', 'grupo%2Fapi'],
        ['a space', 'a b', 'a%20b'],
        ['a percent sign on its own', '100%', '100%25'],
        ['a percent sign before what is not a byte', '%ZZ', '%25ZZ'],
        ['a plus, a literal in a path', 'a+b', 'a%2Bb'],
        ['what would end the path', 'a?b#c', 'a%3Fb%23c'],
    ])('sends %s', async (_case, written, sent) => {
        await fixture.send({
            url: '{{baseUrl}}/users/:id/x',
            pathParams: [{ key: 'id', value: written, enabled: true }],
        });

        expect(fixture.received.at(-1)?.url).toBe(`/users/${sent}/x`);
    });

    it('sends a `:name` filled from its row, and as written with the row switched off', async () => {
        await fixture.send({
            url: '{{baseUrl}}/users/:id/:other/x:batchGet',
            pathParams: [
                { key: 'id', value: 'a b', enabled: true },
                { key: 'other', value: '7', enabled: false },
            ],
        });

        expect(fixture.received.at(-1)?.url).toBe('/users/a%20b/:other/x:batchGet');
    });
});
