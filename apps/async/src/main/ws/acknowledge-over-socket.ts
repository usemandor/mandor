import {
    failure,
    success,
    wsAcknowledgeRequestSchema,
    type Result,
    type WsAcknowledgement,
} from '@mandor/ipc';

import { socketAttempt } from './socket-attempt.js';
import type { SocketManager } from './socket-manager.js';

/** Answers the broker for one message, over the socket that received it. */
export async function acknowledgeOverSocket(
    manager: Pick<SocketManager, 'acknowledge'>,
    raw: unknown,
): Promise<Result<WsAcknowledgement>> {
    const request = wsAcknowledgeRequestSchema.safeParse(raw);

    if (!request.success) {
        return failure('bad-request', request.error.message);
    }

    let confirmed = false;
    const attempted = await socketAttempt('stomp-ack-failed', async () => {
        ({ confirmed } = await manager.acknowledge(request.data));
    });

    return attempted.ok ? success({ confirmed }) : attempted;
}
