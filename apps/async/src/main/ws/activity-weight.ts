import {
    CHANNELS,
    ACTIVITY_WINDOW_BYTES,
    success,
    wsActivityConfigureRequestSchema,
} from '@mandor/ipc';
import { checkedRequest, type HandlerIpc } from '@mandor/host';
import { MIB_BYTES } from '@mandor/schema';

/** The weight of activity the window keeps of a connection, as its settings last said. */
export type ActivityWeight = {
    bytes: () => number;
    remove: () => void;
};

/**
 * Answers the channel the window hands that weight over with. Until it speaks, what the settings
 * start at holds.
 */
export function registerActivityWeight(ipc: HandlerIpc): ActivityWeight {
    let bytes = ACTIVITY_WINDOW_BYTES;

    ipc.handle(CHANNELS.wsActivityConfigure, (_event, raw) => {
        const request = checkedRequest(wsActivityConfigureRequestSchema, raw);

        if (!request.ok) {
            return Promise.resolve(request);
        }

        bytes = request.value.maxMb * MIB_BYTES;

        return Promise.resolve(success({}));
    });

    return {
        bytes: () => bytes,
        remove: () => {
            ipc.removeHandler(CHANNELS.wsActivityConfigure);
        },
    };
}
