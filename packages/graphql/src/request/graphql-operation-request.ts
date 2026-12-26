import { compactJson } from '@mandor/validate';
import { parse as parseJsonc, type ParseError } from 'jsonc-parser';

import { operationsOf } from '../document/operations-of.js';
import { isRecord } from '../is-record.js';
import { GraphqlPayloadError } from './graphql-payload-error.js';
import { chosenOf, sentNameOf } from './operation-to-run.js';

declare global {
    // Only an interface adds to the one the runtime declares.
    // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
    interface JSON {
        /** A piece of JSON that `stringify` writes as it is, never read into a value. */
        rawJSON(text: string): unknown;
        /** The reviver also reads each primitive as it was written. */
        parse(
            text: string,
            reviver: (key: string, value: unknown, context: { source: string }) => unknown,
        ): unknown;
    }
}

/** What a person wrote of one operation, with every `{{var}}` already filled in. */
export type GraphqlOperationInput = {
    query: string;
    /** Resolved text of the variables; blank means none. Comments and trailing commas allowed. */
    variables: string;
    operationName?: string | undefined;
};

/**
 * What a GraphQL server takes of an operation, whether it travels over HTTP or a socket. The
 * variables are an object, unless the way out lets them go as written.
 */
export type GraphqlOperationRequest = {
    query: string;
    variables: unknown;
    operationName: string | undefined;
};

/**
 * What a way out lets leave. A subscription goes over a socket, which is what it lives on, and
 * not over HTTP. What was written goes as it is over HTTP, where the server answers a query that
 * does not parse and variables that are not an object; over a socket the common servers close the
 * line on them, and every operation running on it goes too.
 */
export type GraphqlOperationLimits = { subscriptions: boolean; asWritten: boolean };

/** A number a double cannot hold, or would write another way, stays as the person wrote it. */
function asTyped(_key: string, value: unknown, { source }: { source: string }): unknown {
    return typeof value === 'number' && String(value) !== source ? JSON.rawJSON(source) : value;
}

/**
 * The variables, with the comments and trailing commas the editor lets them have. As written, a
 * value that is not an object goes as it is and a text that is not JSON goes as a string, so the
 * body stays JSON and the server can answer it.
 */
function variablesOf(text: string, asWritten: boolean): unknown {
    const errors: ParseError[] = [];
    const value: unknown = parseJsonc(text, errors, { allowTrailingComma: true });

    if (text.trim() === '') {
        return undefined;
    }

    if (errors.length === 0 && isRecord(value)) {
        // Read again by the runtime: an id past 2^53 and a key named `__proto__` leave as typed.
        return JSON.parse(compactJson(text), asTyped);
    }

    if (!asWritten) {
        throw new GraphqlPayloadError('variables', 'The variables are not a JSON object');
    }

    return errors.length > 0 ? text : value;
}

/**
 * A document that does not parse, as it goes where the limits let it: with the name it was given,
 * since there are no operations to read one from.
 */
function unparsedRequest(
    input: GraphqlOperationInput,
    limits: GraphqlOperationLimits,
    message: string,
): GraphqlOperationRequest {
    if (!limits.asWritten) {
        throw new GraphqlPayloadError('syntax', message);
    }

    const name = input.operationName ?? '';

    return {
        query: input.query,
        variables: variablesOf(input.variables, true),
        operationName: name === '' ? undefined : name,
    };
}

/**
 * The operation a server is asked to run. Throws a `GraphqlPayloadError` for what the limits do
 * not let leave: a subscription, and, where nothing goes as written, a query that does not parse
 * and variables that are not an object.
 */
export function graphqlOperationRequest(
    input: GraphqlOperationInput,
    limits: GraphqlOperationLimits,
): GraphqlOperationRequest {
    const { query, variables } = input;
    const parsed = operationsOf(query);

    if (!parsed.ok) {
        return unparsedRequest(input, limits, parsed.message);
    }

    const operationName = sentNameOf(parsed.operations, input.operationName ?? '');

    if (
        !limits.subscriptions &&
        chosenOf(parsed.operations, operationName)?.kind === 'subscription'
    ) {
        throw new GraphqlPayloadError(
            'subscription',
            'Subscriptions are sent over a socket, not over HTTP',
        );
    }

    return {
        query,
        variables: variablesOf(variables, limits.asWritten),
        operationName: operationName === '' ? undefined : operationName,
    };
}
