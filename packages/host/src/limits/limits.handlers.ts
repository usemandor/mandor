import { CHANNELS, limitsConfigureRequestSchema, success } from '@mandor/ipc';

import { checkedRequest } from '../ipc/checked-request.js';
import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { setLimitsInForce } from './limits-in-force.js';

/** The channel a window hands the limits of its settings over with. */
export function registerLimitsHandlers(ipc: HandlerIpc): () => void {
    ipc.handle(CHANNELS.limitsConfigure, (_event, raw) => {
        const request = checkedRequest(limitsConfigureRequestSchema, raw);

        if (!request.ok) {
            return Promise.resolve(request);
        }

        setLimitsInForce(request.value);

        return Promise.resolve(success({}));
    });

    return () => {
        ipc.removeHandler(CHANNELS.limitsConfigure);
    };
}
