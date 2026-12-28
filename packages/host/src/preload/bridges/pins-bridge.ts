import { CHANNELS, emptyResultSchema, pinsLoadResultSchema, type CoreBridge } from '@mandor/ipc';

import type { BridgeCall } from '../bridge-call.js';

/** What this person pinned on the lateral: read per workspace, written line by line. */
export function createPinsBridge(call: BridgeCall): CoreBridge['pins'] {
    return {
        load: (input) => call(CHANNELS.pinsLoad, pinsLoadResultSchema, input),
        set: (input) => call(CHANNELS.pinSet, emptyResultSchema, input),
    };
}
