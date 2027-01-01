import type { SendResult } from '@mandor/ipc';
import {
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    type HttpResponse,
    REQUEST_ITEM_KIND,
    type ScriptTest,
    type SendableItem,
    type SendableKind,
} from '@mandor/schema';

import { CONTRACT_FAILURES, type ContractFailure } from './contract-failure.js';

/** Why a request of a run did not pass, in the order the rules look for it. */
export const STEP_FAILURES = [
    'error',
    'tests',
    'status',
    'graphql-errors',
    'graphql-unread',
    ...CONTRACT_FAILURES,
] as const;

export type StepFailure = (typeof STEP_FAILURES)[number];

/** What a request of a run knows of how it went, before it is judged. */
export type StepVerdictInput = {
    /** No answer came, or a script of its answer ended in an error. */
    errored: boolean;
    /** What was sent, which says how its status reads; a request of HTTP when absent. */
    kind?: SendableKind | undefined;
    tests: readonly ScriptTest[];
    /** The status the server answered with; null when no answer came. */
    status: number | null;
    graphqlErrors: HttpResponse['graphqlErrors'];
    /** The answer is GraphQL and was too large to read for its errors: nobody looked. */
    graphqlUninspected: boolean;
    /** How the answer falls short of what its request documents, or null when it does not. */
    contract: ContractFailure | null;
    /**
     * A request no test checked fails on its status and on what its GraphQL answer says, and any
     * request on what its contract says.
     */
    strict: boolean;
};

/** What of a send its verdict reads: the kind that left and what came back of it. */
export function answeredOf(
    item: SendableItem | null,
    answer: SendResult,
): Pick<StepVerdictInput, 'kind' | 'status' | 'graphqlErrors' | 'graphqlUninspected'> {
    const response = answer.ok ? answer.value : undefined;

    return {
        kind: item?.kind,
        status: response?.status ?? null,
        graphqlErrors: response?.graphqlErrors,
        graphqlUninspected: response?.graphqlUninspected === true,
    };
}

export type StepVerdict = {
    /** A test of the request ran. */
    verified: boolean;
    failure: StepFailure | null;
};

/**
 * The first status that is an error, by protocol: in HTTP 400 and up, the ones a client or a server
 * gives up with; in gRPC anything but 0, which alone is OK.
 */
const FIRST_ERROR_STATUS: Readonly<Record<SendableKind, number>> = {
    [REQUEST_ITEM_KIND]: 400,
    [GRAPHQL_REQUEST_ITEM_KIND]: 400,
    [GRPC_REQUEST_ITEM_KIND]: 1,
};

/**
 * What a GraphQL answer says that fails a request no test checked: errors inside its 200, or that
 * it was too large to be read for them. Not having looked is not the same as having found none.
 */
function graphqlFailureOf(input: StepVerdictInput): StepFailure | null {
    if ((input.graphqlErrors?.count ?? 0) > 0) {
        return 'graphql-errors';
    }

    return input.graphqlUninspected ? 'graphql-unread' : null;
}

/** What fails a request no test checked: its status, or what its GraphQL answer says. */
function uncheckedFailureOf(input: StepVerdictInput): StepFailure | null {
    if (input.tests.length > 0) {
        return null;
    }

    const firstError = FIRST_ERROR_STATUS[input.kind ?? REQUEST_ITEM_KIND];

    if (input.status !== null && input.status >= firstError) {
        return 'status';
    }

    return graphqlFailureOf(input);
}

/**
 * Why a request did not pass, or null when it did. A request a test checked is judged by its
 * tests; one no test checked is judged by its answer, but only when the run is strict, which also
 * holds every answer to what its request documents.
 */
function failureOf(input: StepVerdictInput): StepFailure | null {
    if (input.errored) {
        return 'error';
    }

    if (input.tests.some((test) => !test.passed)) {
        return 'tests';
    }

    if (!input.strict) {
        return null;
    }

    return uncheckedFailureOf(input) ?? input.contract;
}

/**
 * The one verdict of a request of a run, the one a terminal, a JSON, a JUnit and an agent all
 * tell: whether a test checked it, and why it failed if it did.
 */
export function stepVerdict(input: StepVerdictInput): StepVerdict {
    return { verified: input.tests.length > 0, failure: failureOf(input) };
}
