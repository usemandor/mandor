import { AsyncLocalStorage } from 'node:async_hooks';
import { subscribe, unsubscribe } from 'node:diagnostics_channel';
import type { ClientRequest } from 'node:http';
import type { ClientHttp2Stream } from 'node:http2';
import type { Socket } from 'node:net';

import type { WireRecord } from './wire-record.js';

type Published = { socket: Socket; stream: ClientHttp2Stream; request: ClientRequest };

const owner = new AsyncLocalStorage<WireRecord>();

/** What Node publishes, and what of it belongs to the call that caused it. */
const CHANNELS: Readonly<Record<string, (record: WireRecord, message: Published) => void>> = {
    'net.client.socket': (record, { socket }) => {
        record.dial.addSocket(socket);
    },
    'http2.client.stream.start': (record, { stream }) => {
        record.addStream(stream);
    },
    'http.client.request.start': (record, { request }) => {
        record.dial.addProxyRequest(request);
    },
};

const listeners = Object.entries(CHANNELS).map(([name, take]) => ({
    name,
    listener: (message: unknown) => {
        const record = owner.getStore();

        if (record !== undefined) {
            take(record, message as Published);
        }
    },
}));

let watchers = 0;

/**
 * Runs `open` so that every socket and stream it leads to, now or later, is written into the
 * record. Balanced by one `stopWatching`.
 */
export function watchWire<T>(record: WireRecord, open: () => T): T {
    if (watchers === 0) {
        for (const { name, listener } of listeners) {
            subscribe(name, listener);
        }
    }

    watchers += 1;

    try {
        return owner.run(record, open);
    } catch (error) {
        stopWatching();

        throw error;
    }
}

export function stopWatching(): void {
    watchers -= 1;

    if (watchers === 0) {
        for (const { name, listener } of listeners) {
            unsubscribe(name, listener);
        }
    }
}
