import type { CoreBridge } from '../bridge/core-bridge.js';
import { success } from '../result/success.js';

/** An origin with no history, where nothing is left to bring back. */
export function defaultChanges(): CoreBridge['changes'] {
    return {
        list: () => Promise.resolve(success({ changes: [], next: null, pending: null })),
        read: (input) =>
            Promise.resolve(
                success({
                    id: input.change,
                    title: {
                        undoes: null,
                        verb: 'mixed',
                        what: null,
                        name: '',
                        from: '',
                        count: 0,
                        also: null,
                        more: 0,
                    },
                    author: '',
                    at: '2026-01-01T00:00:00+00:00',
                    unsynced: false,
                    mine: true,
                    files: [],
                    added: 0,
                    removed: 0,
                }),
            ),
        diff: () => Promise.resolve(success({ parts: [] })),
        undo: () => Promise.resolve(success({ status: 'done', left: [] })),
        restore: () => Promise.resolve(success({ status: 'done', left: [] })),
        pending: () => Promise.resolve(success({ pending: null, workspaces: 0 })),
        onMoved: () => () => undefined,
    };
}
