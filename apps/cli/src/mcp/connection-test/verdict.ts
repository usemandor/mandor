import { type EventNote, mergeNotes } from '@mandor/runner';
import { CONNECTION_SCRIPT_EVENTS, type ScriptTest } from '@mandor/schema';

import type { SentView } from './socket-sends.js';

/** How many tests an answer lists: past them the failed ones go first. */
const MOST_TESTS = 100;

type Test = ScriptTest & { event: EventNote['event'] };

/** What a test of a connection knows of how it went, before it is judged. */
export type Happened = {
    opened: boolean;
    sent: readonly SentView[];
    notes: readonly EventNote[];
    /** An emission asked for an ack and got none. */
    unacked: boolean;
    /** Something that was sent never left: the connection dropped, or no stream took it. */
    unsent: boolean;
    /** A gRPC call was ended by this side, or cut with no status of the server. */
    cutShort: boolean;
    /** `strict` was asked and the server ended a gRPC call with a status other than OK. */
    notOk: boolean;
    /** A broker answered that it did not take something published. */
    unpublished: boolean;
    /** A broker refused a topic filter the connection asks for, or never answered for it. */
    unsubscribed: boolean;
    /** The scripts were still running when their time was over. */
    unfinished: boolean;
    /** `waitFor` was given and never came. */
    missed: boolean;
    /** The server hung up, and not as one that is done, before the answer to what was sent. */
    dropped: boolean;
    /** `strict` was asked and the server refused a GraphQL operation. */
    refused: boolean;
    /** `strict` was asked and something sent or received differs from its schema. */
    broken: boolean;
    /** `strict` was asked and something sent or received could not be checked. */
    unjudged: boolean;
};

type Judged = Happened & { tests: readonly Test[] };

/** Why a test of a connection did not pass, in the order they are looked for. */
const FAILURES = [
    [
        'error',
        (judged: Judged) =>
            !judged.opened ||
            judged.unfinished ||
            judged.notes.some((note) => note.error !== undefined),
    ],
    [
        'send',
        (judged: Judged) =>
            judged.unsent ||
            judged.sent.some((each) => each.error !== undefined) ||
            judged.notes.some((note) => note.dropped > 0),
    ],
    ['call', (judged: Judged) => judged.cutShort],
    // First: a STOMP server hangs up over a subscription with an ERROR that does not name it.
    ['subscribe', (judged: Judged) => judged.unsubscribed],
    ['publish', (judged: Judged) => judged.unpublished],
    ['ack', (judged: Judged) => judged.unacked],
    ['tests', (judged: Judged) => judged.tests.some((each) => !each.passed)],
    // As `run_collection` judges it: a status fails a call no test checked.
    ['status', (judged: Judged) => judged.notOk && judged.tests.length === 0],
    // As over HTTP: where a test ran, the errors of the answer are for it to judge.
    ['graphql-errors', (judged: Judged) => judged.refused && judged.tests.length === 0],
    ['contract', (judged: Judged) => judged.broken],
    ['contract-unchecked', (judged: Judged) => judged.unjudged],
    ['wait', (judged: Judged) => judged.missed],
    ['closed', (judged: Judged) => judged.dropped && judged.tests.length === 0],
] as const;

/** The notes of each event that ran, in the order a connection runs them. */
function byEvent(notes: readonly EventNote[]): EventNote[][] {
    return CONNECTION_SCRIPT_EVENTS.map((event) =>
        notes.filter((note) => note.event === event),
    ).filter((each) => each.length > 0);
}

function testsOf(notes: readonly EventNote[]): Test[] {
    return byEvent(notes)
        .flat()
        .flatMap((note) => note.tests.map((test) => ({ event: note.event, ...test })));
}

/** A list the agent can read: a long one keeps its failures and says how many it left out. */
function shown(tests: Test[]): { tests: Test[]; testsOmitted?: number } {
    if (tests.length <= MOST_TESTS) {
        return { tests };
    }

    const failed = tests.filter((each) => !each.passed).slice(0, MOST_TESTS);
    const passed = tests.filter((each) => each.passed).slice(0, MOST_TESTS - failed.length);

    return { tests: [...failed, ...passed], testsOmitted: tests.length - MOST_TESTS };
}

/**
 * The verdict of a test, told as send_request tells its own: the tests of the scripts say whether
 * what arrived was right, and what did not happen fails it beside them.
 */
export function verdictOf(happened: Happened) {
    const tests = testsOf(happened.notes);
    const judged = { ...happened, tests };
    const failure = FAILURES.find(([, failed]) => failed(judged))?.[0] ?? null;

    return { passed: failure === null, verified: tests.length > 0, failure, ...shown(tests) };
}

/** What the scripts said beside their tests: one note for each event that ran. */
export function saidBy(notes: readonly EventNote[]): object[] {
    return byEvent(notes).map((each) => {
        const merged = each.reduce<EventNote | undefined>(mergeNotes, undefined) ?? {};

        return Object.fromEntries(Object.entries(merged).filter(([key]) => key !== 'tests'));
    });
}
