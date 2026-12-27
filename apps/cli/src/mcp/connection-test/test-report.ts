import { TOOL_SECRETS_HINT } from '../../run/secrets-hint.js';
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

/** The answer of a test, taken before its own close, which is no close of the server. */
export function reportOf<Ended>(state: Session, opening: Opening & Partial<Heard<Ended>>) {
    const { socket, notes, target } = state;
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

    return {
        ...verdictOf({ opened, sent, notes, unacked: socket.unacked(), unfinished, missed }),
        opened,
        ...rest,
        environment: target.environment,
        ...(secretsOff ? { secretsOff } : {}),
        ...secretsOf(withheld, sent),
        sent: sent.map((view) => ({ ...view, withheld: undefined })),
        frames: [...socket.frames],
        ...(closure === undefined ? {} : { closure }),
        ...scriptsOf(state),
    };
}
