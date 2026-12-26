import { describe, expect, it } from 'vitest';

import { GraphqlConnectionParamsError } from '../../src/socket/graphql-connection-params-error.js';
import { graphqlFieldsOf } from '../../src/socket/graphql-fields.js';

const SCOPE = [
    {
        name: 'environment',
        values: { token: 'tok_s3cr3t', tenant: 'acme' },
        secret: ['token'],
    },
] as const;

function fieldsOf(connectionParams: string | undefined, secretsOff = false) {
    return graphqlFieldsOf(
        { transport: 'graphql', graphql: { connectionParams } },
        SCOPE,
        secretsOff,
    );
}

describe('the GraphQL dial of a connection', () => {
    it('hands the port the protocol and the wait the person chose', () => {
        expect(
            graphqlFieldsOf(
                {
                    transport: 'graphql',
                    graphql: { protocol: 'graphql-ws', ackTimeoutMs: 800 },
                },
                SCOPE,
                false,
            ),
        ).toEqual({ graphqlProtocol: 'graphql-ws', ackTimeoutMs: 800 });
    });

    it('resolves the variables of the connection parameters, secrets included', () => {
        expect(fieldsOf('{ "auth": "{{token}}", "tenant": "{{tenant}}" }')).toEqual({
            connectionParams: { auth: 'tok_s3cr3t', tenant: 'acme' },
        });
    });

    it('reads the parameters as the editor writes them, with comments and loose commas', () => {
        expect(fieldsOf('{\n  // who asks\n  "tenant": "{{tenant}}",\n}')).toEqual({
            connectionParams: { tenant: 'acme' },
        });
    });

    it('leaves a secret literal when the socket lives with its secrets off', () => {
        expect(fieldsOf('{ "auth": "{{token}}" }', true)).toEqual({
            connectionParams: { auth: '{{token}}' },
        });
    });

    it('sends no parameters when there are none', () => {
        expect(fieldsOf(undefined)).toEqual({});
        expect(fieldsOf('  \n ')).toEqual({});
    });

    it('dials a connection of another transport with nothing of GraphQL', () => {
        expect(
            graphqlFieldsOf(
                { transport: 'websocket', graphql: { connectionParams: '{ "a": 1 }' } },
                SCOPE,
                false,
            ),
        ).toEqual({});
        expect(graphqlFieldsOf({ transport: 'graphql' }, SCOPE, false)).toEqual({});
    });

    it.each([['not json {{token}}'], ['[1, 2]'], ['"{{token}}"'], ['null'], ['42']])(
        'refuses to open when the parameters are not a JSON object: %s',
        (text) => {
            expect(() => fieldsOf(text)).toThrow(GraphqlConnectionParamsError);
        },
    );

    /** The message travels to the window as a log line: what a secret resolved to must not be in it. */
    it('says nothing of what the variables resolved to', () => {
        try {
            fieldsOf('oops {{token}}');
        } catch (error) {
            expect(String(error)).not.toContain('tok_s3cr3t');
        }

        expect.hasAssertions();
    });
});
