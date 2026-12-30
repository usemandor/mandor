import { TOOL_SECRETS_HINT } from '../../run/secrets-hint.js';
import type { ReceivedContract } from './received-contracts.js';
import type { Opening } from './socket-opening.js';
import type { SentView } from './socket-sends.js';
import { scriptsOn, type Session } from './test-session.js';
import { saidBy, verdictOf } from './verdict.js';

/** Why the test stopped listening once the socket was open, and what it lacked then. */
export type Heard<Ended> = {
    sent: SentView[];
    ended: Ended;
    /** `waitFor` was given and never came. */
    missed: boolean;
    /** The scripts were still running when their time was over. */
    unfinished: boolean;
};

/** What the scripts of the connection did: their notes, or their names where none ran. */
function scriptsOf({ target, notes, allowed }: Session) {
    if (!allowed) {
        const skipped = scriptsOn(target.connection);

        return skipped.length === 0 ? {} : { skippedScripts: skipped };
    }

    return notes.length === 0 ? {} : { scriptNotes: saidBy(notes) };
}

/** The secrets the test sent as `{{name}}`, in its handshake or in any of its messages. */
function secretsOf(handshake: readonly string[], sent: readonly SentView[]) {
    const names = new Set([...handshake, ...sent.flatMap((view) => view.withheld ?? [])]);

    return names.size === 0 ? {} : { secretsWithheld: [...names], secretsHint: TOOL_SECRETS_HINT };
}

const BROKEN: ReadonlySet<string> = new Set(['differs', 'unmatched']);

/** What a strict test holds against what left or arrived and the schema of its message. */
function heldAgainst(
    strict: boolean,
    sent: readonly SentView[],
    received: ReadonlyMap<number, ReceivedContract>,
): { broken: boolean; unjudged: boolean } {
    const contracts = strict ? [...sent.map((view) => view.contract), ...received.values()] : [];
    const results = contracts.map((contract) => contract?.result ?? '');

    return {
        broken: results.some((result) => BROKEN.has(result)),
        unjudged: results.includes('unchecked'),
    };
}

/** The frames as answered, each with what its schema says of it. */
function judgedFrames({ socket }: Session, received: ReadonlyMap<number, ReceivedContract>) {
    return socket.frames.map((frame, at) => {
        const contract = received.get(at);

        return contract === undefined ? frame : { ...frame, contract };
    });
}

/** The answer of a test, taken before its own close, which is no close of the server. */
export function reportOf<Ended>(
    state: Session,
    opening: Opening & Partial<Heard<Ended>>,
    received: ReadonlyMap<number, ReceivedContract>,
) {
    const { socket, notes, target, input } = state;
    const {
        entry,
        sent = [],
        secretsOff,
        withheld = [],
        missed = false,
        unfinished = false,
        ...rest
    } = opening;
    const opened = entry !== undefined;
    const closure = opened ? socket.closure() : undefined;
    const held = heldAgainst(input.strict === true, sent, received);
    const unacked = socket.unacked();
    const refused = input.strict === true && socket.refused();

    return {
        ...verdictOf({ opened, sent, notes, unacked, unfinished, missed, refused, ...held }),
        opened,
        ...rest,
        environment: target.environment,
        ...(secretsOff ? { secretsOff } : {}),
        ...secretsOf(withheld, sent),
        sent: sent.map((view) => ({ ...view, withheld: undefined })),
        frames: judgedFrames(state, received),
        ...(closure === undefined ? {} : { closure }),
        ...scriptsOf(state),
    };
}
