import { CLOSE_ANSWER_MS } from '../client/dial-options-of.js';
import type { StompChannel } from './stomp-channel.js';
import type { StompTraffic } from './stomp-traffic.js';

/**
 * Says DISCONNECT and hangs up once the server confirms it, or once it has had long enough: a
 * receipt that never comes does not hold the line. Answers the timer of that wait.
 */
export function sayStompGoodbye(
    channel: Pick<StompChannel, 'close' | 'write'> | undefined,
    traffic: Pick<StompTraffic, 'goodbye'>,
): ReturnType<typeof setTimeout> {
    channel?.write(
        traffic.goodbye(() => {
            channel.close();
        }),
    );

    return setTimeout(() => {
        channel?.close();
    }, CLOSE_ANSWER_MS);
}
