import { HandshakeRefusedError } from './handshake-refused-error.js';
import { hearRefusal } from './hear-refusal.js';
import { xhrAnswerText } from './xhr-answer-text.js';

/** The polling request of an engine: its XHR, and the method it hands its failure over to. */
type PolledRequest = object;

/** Where each engine keeps the two: v2 names them in the open, v4 as its own. */
const POLLING: readonly { failed: string; xhr: string }[] = [
    { failed: 'onError', xhr: 'xhr' },
    { failed: '_onError', xhr: '_xhr' },
];

/** What the engine of either version holds once it dialled: one of the two, by its transport. */
type Carrier = {
    ws?: Parameters<typeof hearRefusal>[0] | undefined;
    pollXhr?: PolledRequest | undefined;
};

/**
 * Makes the first dial of an engine keep what a server answered in the place of the handshake:
 * the websocket transport drops it, and the polling request is aborted, its body with it, right
 * after it says it failed.
 */
export function hearEngineRefusals(engine: object): void {
    const { ws, pollXhr } = Reflect.get(engine, 'transport') as Carrier;

    if (ws !== undefined) {
        hearRefusal(ws);
    }

    if (pollXhr !== undefined) {
        hearPollingRefusal(pollXhr);
    }
}

/** Reads the answer while the XHR still holds it, and hands it over on the error itself. */
function hearPollingRefusal(request: PolledRequest): void {
    for (const names of POLLING) {
        const failed: unknown = Reflect.get(request, names.failed);

        if (typeof failed !== 'function') {
            continue;
        }

        Reflect.set(request, names.failed, (error: unknown) => {
            const answer = xhrAnswerText(Reflect.get(request, names.xhr));
            const told =
                answer === undefined ? error : new HandshakeRefusedError(Number(error), answer);

            Reflect.apply(failed, request, [told]);
        });
    }
}
