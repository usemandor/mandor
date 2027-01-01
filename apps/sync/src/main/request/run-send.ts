import { requestSendRequestSchema, type RequestLive, type SendResult } from '@mandor/ipc';
import { sendItem, type ReadSecretValue, type SendItemDeps } from '@mandor/runner';

import { cutOnReload } from './cut-on-reload.js';
import { inOpenOrigin } from './in-open-origin.js';
import { livePushOf } from './live-push.js';

/**
 * What every request that leaves Sync asks of the app, a send or a question: how a kept value is
 * read, how a url reaches the network, the transport of Request and where tokens are kept.
 */
export type SendDeps = Pick<SendItemDeps, 'networkFor' | 'transport' | 'oauth'> & {
    readSecret: ReadSecretValue;
};

/** A send of the window also tells it what arrives of an answer of events. */
export type WindowSendDeps = SendDeps &
    SendItemDeps & {
        tellLive: (push: RequestLive) => void;
    };

/** The sends in flight, by the id the window gave them: how a cancel finds its request. */
export type Inflight = Map<string, AbortController>;

/**
 * Sends the request the window shows and answers its response. The request is resolved in main,
 * against the environment of the open origin, from what the window wrote: the renderer never
 * chooses what gets dialed. The send is runner's; this is the window's door to it.
 */
export async function runSend(
    deps: WindowSendDeps,
    inflight: Inflight,
    raw: unknown,
    message: unknown,
): Promise<SendResult> {
    const read = inOpenOrigin(requestSendRequestSchema, raw, deps.readSecret);

    if (!read.ok) {
        return read;
    }

    const { input, place } = read.value;
    const controller = new AbortController();

    const live = livePushOf({
        sendId: input.sendId,
        tell: deps.tellLive,
        hold: () =>
            cutOnReload(message, () => {
                controller.abort();
            }),
    });

    inflight.set(input.sendId, controller);

    try {
        return await sendItem({ ...deps, live }, place, input, controller.signal);
    } finally {
        live.close();
        inflight.delete(input.sendId);
    }
}
