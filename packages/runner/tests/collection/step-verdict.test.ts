import { describe, expect, it } from 'vitest';

import {
    answeredOf,
    type StepFailure,
    stepVerdict,
    type StepVerdictInput,
} from '../../src/collection/step-verdict.js';

const PASSING = [{ name: 'is fine', passed: true }];
const FAILING = [{ name: 'is fine', passed: false, message: 'it is not' }];
const BROKEN = { count: 1, messages: ['no such hero'] };

const ANSWER_FAILURES = new Set<StepFailure | null>(['status', 'graphql-errors', 'graphql-unread']);

/** A request that answered 200, no test ran and the answer says nothing is wrong. */
const QUIET: StepVerdictInput = {
    errored: false,
    tests: [],
    status: 200,
    graphqlErrors: undefined,
    graphqlUninspected: false,
    contract: null,
    strict: false,
};

function verdictOf(changes: Partial<StepVerdictInput>) {
    return stepVerdict({ ...QUIET, ...changes });
}

describe('what a step of a run is checked by', () => {
    it('is verified once a test of it ran, and by nothing else', () => {
        expect(verdictOf({ tests: PASSING }).verified).toBe(true);
        expect(verdictOf({ tests: FAILING }).verified).toBe(true);
        expect(verdictOf({}).verified).toBe(false);
        expect(verdictOf({ status: 500, graphqlErrors: BROKEN, strict: true }).verified).toBe(
            false,
        );
        expect(verdictOf({ errored: true, status: null }).verified).toBe(false);
    });
});

describe('why a step fails', () => {
    /** gRPC counts its statuses from 0, which alone is OK. */
    it('fails an unchecked gRPC call on any status but OK', () => {
        const call = { kind: 'grpc', strict: true } as const;

        expect(verdictOf({ ...call, status: 0 }).failure).toBeNull();
        expect(verdictOf({ ...call, status: 5 }).failure).toBe('status');
        expect(verdictOf({ ...call, status: 5, tests: PASSING }).failure).toBeNull();
        expect(verdictOf({ ...call, status: 5, strict: false }).failure).toBeNull();
    });

    it.each<{ name: string; changes: Partial<StepVerdictInput>; failure: StepFailure | null }>([
        { name: 'nothing is wrong and no test ran', changes: {}, failure: null },
        { name: 'its tests pass', changes: { tests: PASSING }, failure: null },
        { name: 'a test fails', changes: { tests: FAILING }, failure: 'tests' },
        {
            name: 'a test fails among tests that pass',
            changes: { tests: [...PASSING, ...FAILING] },
            failure: 'tests',
        },
        { name: 'no answer came', changes: { errored: true, status: null }, failure: 'error' },
        { name: 'a script of its answer ended', changes: { errored: true }, failure: 'error' },
        {
            name: 'it ended in an error, whatever its tests say',
            changes: { errored: true, tests: FAILING, status: 500, strict: true },
            failure: 'error',
        },
    ])('says $failure when $name, strict or not', ({ changes, failure }) => {
        expect(verdictOf({ ...changes, strict: false }).failure).toBe(failure);
        expect(verdictOf({ ...changes, strict: true }).failure).toBe(failure);
    });

    it.each([400, 404, 500, 503])('lets a %s with no test pass unless it is strict', (status) => {
        expect(verdictOf({ status }).failure).toBeNull();
        expect(verdictOf({ status, strict: true }).failure).toBe('status');
    });

    it.each([200, 201, 204, 302, 399])('lets a %s with no test pass, strict or not', (status) => {
        expect(verdictOf({ status, strict: true }).failure).toBeNull();
    });

    it('fails a 200 whose GraphQL errors no test checked only when it is strict', () => {
        expect(verdictOf({ graphqlErrors: BROKEN }).failure).toBeNull();
        expect(verdictOf({ graphqlErrors: BROKEN, strict: true }).failure).toBe('graphql-errors');
    });

    it('fails a GraphQL answer nobody read, which no test checked, only when it is strict', () => {
        expect(verdictOf({ graphqlUninspected: true }).failure).toBeNull();
        expect(verdictOf({ graphqlUninspected: true, strict: true }).failure).toBe(
            'graphql-unread',
        );
    });

    it('lets a test that passes rule over a GraphQL answer nobody read', () => {
        const input = { graphqlUninspected: true, tests: PASSING };

        expect(verdictOf({ ...input, strict: false }).failure).toBeNull();
        expect(verdictOf({ ...input, strict: true }).failure).toBeNull();
    });

    it('fails a GraphQL answer nobody read when its test fails, for the test', () => {
        expect(verdictOf({ graphqlUninspected: true, tests: FAILING, strict: true }).failure).toBe(
            'tests',
        );
    });

    it('tells the status before an answer nobody read when both are there', () => {
        expect(verdictOf({ status: 502, graphqlUninspected: true, strict: true }).failure).toBe(
            'status',
        );
    });

    it('does not call a step verified for an answer nobody read', () => {
        expect(verdictOf({ graphqlUninspected: true, strict: true }).verified).toBe(false);
    });

    it('reads no errors of GraphQL from a count of none', () => {
        expect(
            verdictOf({ graphqlErrors: { count: 0, messages: [] }, strict: true }).failure,
        ).toBeNull();
    });

    it('tells the status before the GraphQL errors when both are there', () => {
        expect(verdictOf({ status: 400, graphqlErrors: BROKEN, strict: true }).failure).toBe(
            'status',
        );
    });

    /** With tests, the tests rule: the request chose what to check, and strict adds nothing. */
    it.each([200, 404, 500])('lets tests that pass rule over a %s, strict or not', (status) => {
        const input = { status, tests: PASSING, graphqlErrors: BROKEN };

        expect(verdictOf({ ...input, strict: false }).failure).toBeNull();
        expect(verdictOf({ ...input, strict: true }).failure).toBeNull();
    });
});

/** What the request documents is one more thing no status says: strict holds an answer to it. */
describe('an answer that differs from what its request documents', () => {
    it.each([{ tests: [] }, { tests: PASSING }])(
        'fails only when the run is strict, with tests $tests.length',
        ({ tests }) => {
            expect(verdictOf({ contract: 'contract', tests }).failure).toBeNull();
            expect(verdictOf({ contract: 'contract', tests, strict: true }).failure).toBe(
                'contract',
            );
        },
    );

    it.each(['contract-sent-body', 'contract-undocumented', 'contract-unchecked'] as const)(
        'names what the contract says: %s',
        (contract) => {
            expect(verdictOf({ contract, tests: PASSING }).failure).toBeNull();
            expect(verdictOf({ contract, tests: PASSING, strict: true }).failure).toBe(contract);
        },
    );

    it.each<{ changes: Partial<StepVerdictInput>; failure: StepFailure }>([
        { changes: { errored: true }, failure: 'error' },
        { changes: { tests: FAILING }, failure: 'tests' },
        { changes: { status: 500 }, failure: 'status' },
        { changes: { graphqlErrors: BROKEN }, failure: 'graphql-errors' },
    ])('is told after $failure', ({ changes, failure }) => {
        expect(verdictOf({ ...changes, contract: 'contract', strict: true }).failure).toBe(failure);
    });
});

/** Every way the seven facts of a step can combine: the rules hold in all, not only in a row. */
function combinations(): StepVerdictInput[] {
    const tests = [[], PASSING, FAILING];
    const statuses = [200, 404, 500];
    const errors = [undefined, BROKEN];

    return [false, true].flatMap((errored) =>
        tests.flatMap((ran) =>
            statuses.flatMap((status) =>
                errors.flatMap((graphqlErrors) =>
                    [false, true].flatMap((graphqlUninspected) =>
                        [null, 'contract' as const].flatMap((contract) =>
                            [false, true].map((strict) => ({
                                errored,
                                tests: ran,
                                status,
                                graphqlErrors,
                                graphqlUninspected,
                                contract,
                                strict,
                            })),
                        ),
                    ),
                ),
            ),
        ),
    );
}

describe('every combination of what a step knows', () => {
    it('fails for the status or what GraphQL says only when it is strict and nothing else decided', () => {
        const byAnswer = combinations().filter((input) =>
            ANSWER_FAILURES.has(stepVerdict(input).failure),
        );

        expect(byAnswer).toHaveLength(22);

        for (const input of byAnswer) {
            expect(input).toMatchObject({ strict: true, errored: false, tests: [] });
        }
    });

    it('fails every step that errored or whose test failed, in both modes', () => {
        const decided = combinations().filter(
            ({ errored, tests }) => errored || tests.some((test) => !test.passed),
        );

        expect(decided).toHaveLength(192);

        for (const input of decided) {
            expect(stepVerdict(input).failure).not.toBeNull();
        }
    });

    it('is the same verdict in both modes for a step with tests whose answer keeps its contract', () => {
        const checked = combinations().filter(
            ({ tests, contract }) => tests.length > 0 && contract === null,
        );

        expect(checked).toHaveLength(96);

        for (const input of checked) {
            expect(stepVerdict({ ...input, strict: true })).toEqual(
                stepVerdict({ ...input, strict: false }),
            );
        }
    });
});

describe('what a verdict reads of a send', () => {
    it('is the kind that left and the status it got, and neither for a send with no answer', () => {
        const refused = { ok: false, error: { code: 'unknown', message: '' } } as const;

        expect(answeredOf(null, refused)).toEqual({
            kind: undefined,
            status: null,
            graphqlErrors: undefined,
            graphqlUninspected: false,
        });
    });
});
