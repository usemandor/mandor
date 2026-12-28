import type { FolderChainLevel, SendableItem } from '@mandor/schema';

import {
    asksWithHead,
    documentsAShape,
    type ResponseContract,
} from '../request/response-contract.js';

/** The ways an answer, or the body that asked for it, falls short of what the request documents. */
export const CONTRACT_FAILURES = [
    'contract',
    'contract-sent-body',
    'contract-undocumented',
    'contract-unchecked',
] as const;

export type ContractFailure = (typeof CONTRACT_FAILURES)[number];

/** An answer as it was checked: the request that asked, its status and what its contract says. */
export type CheckedAnswer = {
    item: SendableItem;
    status: number;
    contract: ResponseContract;
    /** The levels above the request, whose responses document it too. */
    chain?: readonly FolderChainLevel[] | undefined;
};

function accepted(status: number): boolean {
    return status >= 200 && status < 300;
}

/** The body that left breaks the schema of its request. */
function brokenBody({ sentBody }: ResponseContract): boolean {
    return (sentBody?.differences.length ?? 0) > 0;
}

/**
 * A status the request had to document: one with examples of its own and a shape among its
 * responses, its own or from above. Writing a response on a collection turns the check on for
 * nothing, and moving one up to it turns it off for nothing.
 */
function missedStatus({ item, contract, chain }: CheckedAnswer): boolean {
    return (
        contract.result === 'undocumented' &&
        item.examples.length > 0 &&
        documentsAShape(item, chain)
    );
}

/** A 4xx to a body that breaks its schema is the server saying no to it, as the test meant. */
function refusedAsMeant({ status, contract }: CheckedAnswer): boolean {
    return status >= 400 && status < 500 && brokenBody(contract);
}

/** What a strict run holds against an answer, the first that holds names the failure. */
const RULES: readonly (readonly [ContractFailure, (answer: CheckedAnswer) => boolean])[] = [
    ['contract', ({ contract }) => contract.result === 'differs'],
    ['contract-sent-body', ({ status, contract }) => accepted(status) && brokenBody(contract)],
    ['contract-undocumented', (answer) => missedStatus(answer) && !refusedAsMeant(answer)],
    [
        'contract-unchecked',
        ({ item, contract }) => contract.result === 'unchecked' && !asksWithHead(item),
    ],
];

/**
 * How an answer falls short of what its request documents: it differs, the server accepted a body
 * the request's own schema refuses, its status is none of the documented ones, or it was never
 * judged. A request with no example of its own, or with no shape anywhere in its responses, falls
 * short of nothing by its status.
 */
export function contractFailureOf(answer: CheckedAnswer): ContractFailure | null {
    return RULES.find(([, holds]) => holds(answer))?.[0] ?? null;
}
