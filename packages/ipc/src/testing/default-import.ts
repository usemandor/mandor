import type { CoreBridge } from '../bridge/core-bridge.js';
import { success } from '../result/success.js';

export function defaultImport(): CoreBridge['import'] {
    return {
        add: () => Promise.resolve(success({ added: 0 })),
        start: () => Promise.resolve(success({})),
        stop: () => Promise.resolve(success({})),
        retry: () => Promise.resolve(success({})),
        forget: () => Promise.resolve(success({})),
        rows: () => Promise.resolve(success({ rows: [] })),
        onRowsChanged: () => () => undefined,
    };
}
