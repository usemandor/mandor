import {
    asRecord,
    type ComponentModels,
    type InteropResponseExample,
    type InteropSharedResponse,
    recordAt,
    textAt,
} from '@mandor/interop-core';
import { isResponseName } from '@mandor/schema';

import { followed } from '../document/followed.js';
import { OWN_STATUS, USUAL_STATUS } from '../export/shared-responses.js';
import { asWritten } from './as-written.js';
import type { HttpOperation } from './map-operations.js';
import { responsesOf } from './map-responses.js';

type Reading = {
    document: Record<string, unknown>;
    declared: Record<string, unknown>;
    calling: ComponentModels['calling'];
};

/** The operations of a document and the responses of its components that they share. */
export type Shared = { operations: HttpOperation[]; responses: InteropSharedResponse[] };

/** What a shared response says, out of the answer of an operation that calls it. */
function saidOf(response: InteropResponseExample): InteropSharedResponse {
    const said = { ...response };

    delete said.sentWith;
    delete said.shared;

    return said;
}

/** An answer of its own: what a component says under another status than it already has. */
function inline(response: InteropResponseExample): InteropResponseExample {
    const own = { ...response };

    delete own.shared;

    return own;
}

/** One component has one status: the first that calls it says it, and the others stay inline. */
function claimed(
    response: InteropResponseExample,
    held: Map<string, InteropSharedResponse>,
): InteropResponseExample {
    const { shared } = response;

    if (shared === undefined) {
        return response;
    }

    const there = held.get(shared);

    if (there === undefined) {
        held.set(shared, saidOf(response));

        return response;
    }

    return there.status === response.status ? response : inline(response);
}

/** A response of the components that no operation calls, when it says one answer alone. */
function uncalled(name: string, reading: Reading): InteropSharedResponse[] {
    const { document, declared, calling } = reading;
    const component = recordAt(recordAt(document, 'components'), 'responses')[name];
    const status = textAt(asRecord(component), OWN_STATUS) ?? USUAL_STATUS;
    const written = recordAt(recordAt(declared, 'components'), 'responses')[name];
    const answers = responsesOf({ responses: { [status]: component } }, document, () =>
        asWritten(written, declared, calling),
    );
    const [only, ...others] = answers;

    return only === undefined || others.length > 0 ? [] : [saidOf({ ...only, name, status })];
}

/**
 * The responses of the components as the shared responses the workspace keeps, in the order of the
 * document: every one that says one answer alone, called or not.
 */
export function sharedResponsesOf(found: readonly HttpOperation[], reading: Reading): Shared {
    const held = new Map<string, InteropSharedResponse>();
    const operations = found.map((operation) => {
        const responses = operation.http.responses.map((each) => claimed(each, held));

        return { ...operation, http: { ...operation.http, responses } };
    });
    const components = followed(
        recordAt(recordAt(reading.declared, 'components'), 'responses'),
        reading.declared,
    );
    const responses = Object.keys(components)
        .filter((name) => isResponseName(name))
        .flatMap((name) => held.get(name) ?? uncalled(name, reading));

    return { operations, responses };
}
