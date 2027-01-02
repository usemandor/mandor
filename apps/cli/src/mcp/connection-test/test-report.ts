import type { WithheldCauses } from '@mandor/runner';

import type { HintReader } from '../../run/secrets-hint.js';
import { publishRefused, subscriptionsStand } from './broker-frames.js';
import { secretsHint } from '../withheld-view.js';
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

type Opened = { withheld: readonly string[]; withheldCauses?: WithheldCauses | undefined };

/** The secrets the test sent as `{{name}}`, in its handshake or in any of its messages. */
function secretsOf(handshake: Opened, sent: readonly SentView[], reader: HintReader) {
    const told = [handshake, ...sent];
    const names = new Set(told.flatMap((each) => each.withheld ?? []));

    if (names.size === 0) {
        return {};
    }

    return {
        secretsWithheld: [...names],
        secretsHint: secretsHint(told, reader).secretsHint,
    };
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

/**
 * The closes of a server that is done: a normal one, one that gives no code, the 0 of MQTT, and the
 * status of a stream that only ended.
 */
const DONE: ReadonlySet<number> = new Set([0, 200, 204, 1000, 1005]);

/**
 * Whether the server hung up on an error, which ended the test. One of Socket.IO that puts the
 * client out never says why, so it is not taken for one that is done.
 */
function hungUp(
    ended: string | undefined,
    { closure, putOut }: Pick<Session['socket'], 'closure' | 'putOut'>,
): boolean {
    const closed = closure();

    return ended === 'closed' && closed !== undefined && (putOut() || !DONE.has(closed.code));
}

/** What a broker did not take: a publish, or a filter the connection asks for. */
function brokerAnswers(frames: Session['socket']['frames'], asked = 0) {
    return {
        unpublished: publishRefused(frames),
        unsubscribed: !subscriptionsStand(frames, asked),
    };
}

/** What the socket says of what was sent; `strict` asks for what the server refused too. */
function socketAnswers(socket: Session['socket'], strict: boolean) {
    return {
        unacked: socket.unacked(),
        // A call still waiting for a free stream never left.
        unsent: socket.unsent() || socket.calls.held(),
        cutShort: socket.calls.cutShort(),
        notOk: strict && socket.calls.notOk(),
        refused: strict && socket.refused(),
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
export function reportOf<Ended extends string>(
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
        withheldCauses,
        missed = false,
        unfinished = false,
        asked,
        ...rest
    } = opening;
    const opened = entry !== undefined;
    const closure = opened ? socket.closure() : undefined;
    const dropped = opened && hungUp(rest.ended, socket);
    const held = heldAgainst(input.strict === true, sent, received);
    const verdict = verdictOf({
        opened,
        sent,
        notes,
        ...socketAnswers(socket, input.strict === true),
        unfinished,
        missed,
        dropped,
        ...brokerAnswers(socket.frames, asked),
        ...held,
    });

    // The verdict is of what was heard. The calls still alive end after it, so each one says how.
    socket.endCalls(target.open.connectionId);

    return {
        ...verdict,
        opened,
        ...rest,
        environment: target.environment,
        ...(secretsOff ? { secretsOff } : {}),
        ...secretsOf({ withheld, withheldCauses }, sent, target.reader),
        sent: sent.map((view) => ({ ...view, withheld: undefined, withheldCauses: undefined })),
        frames: judgedFrames(state, received),
        ...(closure === undefined ? {} : { closure }),
        ...scriptsOf(state),
    };
}
