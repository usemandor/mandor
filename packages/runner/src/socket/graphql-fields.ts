import type { WsOpenRequest } from '@mandor/ipc';
import { wireJson } from '@mandor/validate';
import { resolveText, type VariableScope } from '@mandor/vars';

import { GraphqlConnectionParamsError } from './graphql-connection-params-error.js';
import type { SocketOpenRequest } from './socket-requests.js';

/**
 * What the greeting carries, resolved here and nowhere else: a value of the environment is a
 * string in this process only. The text is JSONC, as the editor writes it; a socket that lives
 * with its secrets off resolves them off, like each of its frames.
 */
function paramsOf(
    text: string,
    scope: VariableScope,
    secretsOff: boolean,
): Record<string, unknown> | undefined {
    const resolved = resolveText(text, scope, secretsOff ? { secrets: 'off' } : {}).text;

    if (resolved.trim() === '') {
        return undefined;
    }

    let value: unknown;

    try {
        value = JSON.parse(wireJson(resolved));
    } catch {
        throw new GraphqlConnectionParamsError();
    }

    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new GraphqlConnectionParamsError();
    }

    return Object.fromEntries(Object.entries(value));
}

/**
 * The GraphQL dial flattened for the port. Only a GraphQL connection has one, so a group left
 * on a connection of another transport dials nothing and refuses nothing. Parameters that are
 * not a JSON object stop the open: the server would be greeted with something nobody wrote.
 */
export function graphqlFieldsOf(
    input: Pick<WsOpenRequest, 'graphql' | 'transport'>,
    scope: VariableScope,
    secretsOff: boolean,
): Partial<SocketOpenRequest> {
    const { graphql } = input;

    if (input.transport !== 'graphql' || graphql === undefined) {
        return {};
    }

    const params = paramsOf(graphql.connectionParams ?? '', scope, secretsOff);

    return {
        ...(graphql.protocol === undefined ? {} : { graphqlProtocol: graphql.protocol }),
        ...(params === undefined ? {} : { connectionParams: params }),
        ...(graphql.ackTimeoutMs === undefined ? {} : { ackTimeoutMs: graphql.ackTimeoutMs }),
    };
}
