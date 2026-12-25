import { AuthTokenError } from '../auth-token-error.js';
import type { StoredToken } from './stored-token.js';

/** A flow running, the signal of the caller that started it and the switch that cuts it. */
type Flow = {
    token: Promise<StoredToken>;
    signal: AbortSignal | undefined;
    cut: AbortController;
    /** The flow that took its place, whose answer is the one of everyone who waited on this. */
    successor?: Flow;
};

type Start = (cut: AbortSignal) => Promise<StoredToken>;

/** Who waits for a flow: what it would start by itself, and how long it waits. */
type Caller = { key: string; signal: AbortSignal | undefined; start: Start };

const running = new Map<string, Flow>();

function started({ key, signal, start }: Caller): Flow {
    const cut = new AbortController();
    const token = start(cut.signal).finally(() => {
        // A flow that was cut leaves the place to the one that took it.
        if (running.get(key) === flow) {
            running.delete(key);
        }
    });
    const flow: Flow = { token, signal, cut };

    running.set(key, flow);

    return flow;
}

/** Waits for a flow another caller started, as long as the signal of this one lets it. */
function joined(
    token: Promise<StoredToken>,
    signal: AbortSignal | undefined,
): Promise<StoredToken> {
    if (signal === undefined) {
        return token;
    }

    return new Promise((resolve, reject) => {
        function cut(): void {
            reject(new AuthTokenError('auth-cancelled', 'the request was aborted'));
        }

        signal.addEventListener('abort', cut, { once: true });

        if (signal.aborted) {
            cut();
        }

        void token.then(resolve, reject).finally(() => {
            signal.removeEventListener('abort', cut);
        });
    });
}

/** The end of a flow as one caller takes it. */
async function answerOf(
    flow: Flow,
    wait: Promise<StoredToken>,
    caller: Caller,
): Promise<StoredToken> {
    try {
        return await wait;
    } catch (error) {
        if (caller.signal?.aborted === true) {
            throw error;
        }

        if (flow.successor !== undefined) {
            const { successor } = flow;

            return answerOf(successor, joined(successor.token, caller.signal), caller);
        }

        if (flow.signal?.aborted === true) {
            return inFlight(caller.key, caller.signal, caller.start);
        }

        throw error;
    }
}

/**
 * One flow per key at a time: a caller that arrives while the same flow runs waits for it and
 * gets its answer, instead of opening a second browser for the same person. It waits only as long
 * as its own signal lets it; and a flow cut short because the caller that started it stopped is
 * no answer for it, so it starts its own. A caller told to `restart` cuts the flow running and
 * starts another, whose answer is then everyone's. Any other end of the flow, a refusal of the
 * person included, is the answer of everyone who waited.
 */
export async function inFlight(
    key: string,
    signal: AbortSignal | undefined,
    start: Start,
    restart = false,
): Promise<StoredToken> {
    const caller = { key, signal, start };
    const existing = running.get(key);

    if (existing !== undefined && !restart) {
        return answerOf(existing, joined(existing.token, signal), caller);
    }

    existing?.cut.abort();

    const flow = started(caller);

    if (existing !== undefined) {
        existing.successor = flow;
    }

    return answerOf(flow, flow.token, caller);
}
