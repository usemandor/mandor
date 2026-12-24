import { sniffSoleFile, type InteropFormat } from '@mandor/interop-core';
import type { WorkspaceKind } from '@mandor/schema';

import { sniffMandor } from './document/sniff-mandor.js';

/**
 * The items of the other app, which a file of this one has no place for: an operation is outlined
 * as a message, and a GraphQL request as a request.
 */
const OTHER_APP_ITEMS: Record<WorkspaceKind, InteropFormat['unwritten']> = {
    sync: { message: 'itemUnreadable' },
    async: { request: 'itemUnreadable' },
};

/**
 * The native format of the exchange: a whole workspace in one `.mandor.yaml`. It is bound to the
 * app that lists it, since a bundle of the other app holds items this one has no tab for.
 */
export function mandorFormatFor(app: WorkspaceKind): InteropFormat {
    return {
        id: 'mandor',
        label: 'Mandor',
        reads: ['yaml', 'yml'],
        marks: ['mandor: workspace', '"mandor"'],
        writes: ['yaml'],
        scopes: ['workspace'],
        input: 'file',
        ownWorkspace: true,
        unwritten: OTHER_APP_ITEMS[app],
        unkept: { collection: {}, folder: {} },
        sniff: sniffSoleFile(sniffMandor),
        load: async () => (await import('./mandor-codec.js')).mandorCodecFor(app),
    };
}
