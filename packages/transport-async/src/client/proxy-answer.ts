import type { Socket } from 'node:net';

import { httpAnswerText } from './http-answer-text.js';

/** The part of a socket an agent plays the refusal of its proxy into. */
type Sink = { listenerCount: () => number; push: (chunk: Buffer | null) => boolean };

/** A listener an agent left on the request, to play that refusal once it has a socket. */
export type Replay = (socket: Socket) => void;

/**
 * What a proxy said when it turned a tunnel down, as one text. `https-proxy-agent` keeps those
 * bytes to play them into the socket the request is given: they are played into a sink instead.
 */
export function proxyAnswerOf(replays: readonly Replay[]): string | undefined {
    const chunks: Buffer[] = [];
    const sink: Sink = {
        listenerCount: () => 1,
        push: (chunk) => {
            if (chunk !== null) {
                chunks.push(chunk);
            }

            return true;
        },
    };

    for (const replay of replays) {
        // Only those two parts of a socket are asked of it.
        Reflect.apply(replay, undefined, [sink]);
    }

    return answerText(Buffer.concat(chunks).toString());
}

function answerText(raw: string): string | undefined {
    // The agent hands nothing over before the blank line that ends the head has come.
    const end = raw.indexOf('\r\n\r\n');
    const [first = '', ...headers] = raw.slice(0, end).split('\r\n');
    const [, status = '', ...words] = first.split(' ');

    if (status === '') {
        return undefined;
    }

    return httpAnswerText({
        status: Number(status),
        statusText: words.join(' '),
        headers,
        body: raw.slice(end + 4),
    });
}
