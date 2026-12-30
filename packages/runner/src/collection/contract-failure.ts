import type { SendableItem } from '@mandor/schema';

import {
    asksWithHead,
    documentsAShape,
    type ResponseContract,
} from '../request/response-contract.js';
import { BEYOND_SCHEMA_NOTE } from '../request/schema-verdict.js';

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
};

function accepted(status: number): boolean {
    return status >= 200 && status < 300;
}

/** The body that left breaks the schema of its request. */
function brokenBody({ sentBody }: ResponseContract): boolean {
    return (sentBody?.differences.length ?? 0) > 0;
}

/** A status the request had to document: one whose examples wrote a shape. */
function missedStatus({ item, contract }: CheckedAnswer): boolean {
    return contract.result === 'undocumented' && documentsAShape(item);
}

/** A 4xx to a body that breaks its schema is the server saying no to it, as the test meant. */
function refusedAsMeant({ status, contract }: CheckedAnswer): boolean {
    return status >= 400 && status < 500 && brokenBody(contract);
}

/** Not judged, and could have been: a HEAD answer and a text no schema reads could not. */
function leftUnjudged({ item, contract }: CheckedAnswer): boolean {
    return (
        contract.result === 'unchecked' &&
        !asksWithHead(item) &&
        contract.note !== BEYOND_SCHEMA_NOTE
    );
}

/** What a strict run holds against an answer, the first that holds names the failure. */
const RULES: readonly (readonly [ContractFailure, (answer: CheckedAnswer) => boolean])[] = [
    ['contract', ({ contract }) => contract.result === 'differs'],
    ['contract-sent-body', ({ status, contract }) => accepted(status) && brokenBody(contract)],
    ['contract-undocumented', (answer) => missedStatus(answer) && !refusedAsMeant(answer)],
    ['contract-unchecked', leftUnjudged],
];

/**
 * How an answer falls short of what its request documents: it differs, the server accepted a body
 * the request's own schema refuses, its status is none of the documented ones, or it was never
 * judged though it could be. A request with no shape in any of its examples falls short of nothing
 * by its status.
 */
export function contractFailureOf(answer: CheckedAnswer): ContractFailure | null {
    return RULES.find(([, holds]) => holds(answer))?.[0] ?? null;
}
