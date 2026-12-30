import type { CoreBridge } from '../bridge/core-bridge.js';
import { success } from '../result/success.js';

/** Nothing pinned, and every pin taken. */
export function defaultPins(): CoreBridge['pins'] {
    return {
        load: () => Promise.resolve(success({ collections: [], docs: [], models: [] })),
        set: () => Promise.resolve(success({})),
    };
}
