import type { CoreBridge } from '../bridge/core-bridge.js';
import { success } from '../result/success.js';

/** A workspace with no shared responses, where whatever is done to one is done. */
export function defaultResponse(): CoreBridge['response'] {
    return {
        create: (input) => Promise.resolve(success(input.name)),
        read: ({ name }) =>
            Promise.resolve(
                success({ name, folder: '', status: '200', contentType: '', body: '' }),
            ),
        write: () => Promise.resolve(success({})),
        rename: () => Promise.resolve(success({ renamed: 0 })),
        delete: () => Promise.resolve(success({})),
        uses: () => Promise.resolve(success([])),
        add: () => Promise.resolve(success({ paths: [], had: 0 })),
        remove: () => Promise.resolve(success({})),
    };
}
