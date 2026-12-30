// What `graphql-refusal.ts` holds against a strict test of a GraphQL connection: an operation the
// server refused, unless a test of its scripts is there to judge the answer.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startGraphqlServer } from '../../../../../../packages/transport-async/tests/support/graphql-server.js';
import {
    type ConnectionFixture,
    startConnectionFixture,
} from '../../support/connection-fixture.js';

let fixture: ConnectionFixture;
let server: Awaited<ReturnType<typeof startGraphqlServer>>;

beforeEach(async () => {
    fixture = await startConnectionFixture({ scripts: true });
    server = await startGraphqlServer();
    await fixture.connection('gql', { transport: 'graphql', url: server.url });
});

afterEach(async () => {
    await fixture.stop();
    await server.close();
});

async function run(query: string, strict: boolean, id = 'chat/gql') {
    const asked = await fixture.saved('asked', 'operation', {
        graphql: { query, variables: '' },
    });

    return fixture.test({ id, send: [asked], strict });
}

describe('a strict test of a GraphQL connection', () => {
    it.each([
        ['with errors in its result', '{ boom }'],
        ['with an error frame', '{ nope }'],
    ])('fails an operation the server refused %s', async (_how, query) => {
        const report = await run(query, true);

        expect(report).toMatchObject({
            passed: false,
            verified: false,
            failure: 'graphql-errors',
        });
    });

    it('passes an operation the server answered', async () => {
        const report = await run('{ hello }', true);

        expect(report).toMatchObject({ passed: true, failure: null });
    });

    it('leaves a refusal to the reader when it is not strict', async () => {
        const report = await run('{ boom }', false);

        expect(report).toMatchObject({ passed: true, failure: null });
    });

    it('lets the tests of the scripts judge, when one ran', async () => {
        await fixture.connection('tested', {
            transport: 'graphql',
            url: server.url,
            scripts: { onMessage: { source: 'mandor.test("answered", () => {});' } },
        });

        const report = await run('{ boom }', true, 'chat/tested');

        expect(report).toMatchObject({ passed: true, verified: true, failure: null });
    });
});
