import { CHANNELS, emptyResultSchema, type CoreBridge } from '@mandor/ipc';

import type { BridgeCall } from '../bridge-call.js';

/** The limits of the settings, handed to main. */
export function createLimitsBridge(call: BridgeCall): CoreBridge['limits'] {
    return { configure: (input) => call(CHANNELS.limitsConfigure, emptyResultSchema, input) };
}
