import type { CoreBridge } from '../bridge/core-bridge.js';
import { success } from '../result/success.js';

/** A workspace with no models, where whatever is done to one is done. */
export function defaultModel(): CoreBridge['model'] {
    return {
        create: (input) => Promise.resolve(success(input.name)),
        delete: () => Promise.resolve(success({})),
        list: () => Promise.resolve(success([])),
        read: (input) => Promise.resolve(success({ name: input.name, folder: '', schema: '' })),
        rename: () => Promise.resolve(success({ renamed: 0, review: [] })),
        write: () => Promise.resolve(success({})),
        revert: (input) => Promise.resolve(success({ name: input.name, folder: '', schema: '' })),
        createFolder: () => Promise.resolve(success({})),
        renameFolder: () => Promise.resolve(success({})),
        deleteFolder: () => Promise.resolve(success({})),
        move: () => Promise.resolve(success({})),
        uses: () => Promise.resolve(success([])),
        schemas: () => Promise.resolve(success([])),
    };
}
