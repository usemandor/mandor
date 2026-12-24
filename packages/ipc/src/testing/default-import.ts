import type { CoreBridge } from '../bridge/core-bridge.js';
import { success } from '../result/success.js';

const EMPTY_PLAN = { name: '', plan: { identity: null, entries: [] } };

export function defaultImport(): CoreBridge['import'] {
    return {
        add: () => Promise.resolve(success({ added: 0 })),
        start: () => Promise.resolve(success({})),
        stop: () => Promise.resolve(success({})),
        retry: () => Promise.resolve(success({})),
        forget: () => Promise.resolve(success({})),
        rows: () => Promise.resolve(success({ rows: [] })),
        onRowsChanged: () => () => undefined,
        plan: () => Promise.resolve(success(EMPTY_PLAN)),
        apply: ({ target }) =>
            Promise.resolve(
                success({
                    applied: 0,
                    workspaceId: 'workspaceId' in target ? target.workspaceId : 'imported',
                }),
            ),
        pick: () => Promise.resolve(success({ files: null })),
        cancel: () => Promise.resolve(success({})),
        onProgress: () => () => undefined,
    };
}
