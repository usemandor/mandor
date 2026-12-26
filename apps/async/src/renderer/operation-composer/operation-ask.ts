import type { UnsavedAsk } from '@mandor/shell';

import { namedAsk } from '../composer/named-ask.js';
import { operationComposerStore } from './operation-composer-store.js';
import { operationComposerUnsaved } from './operation-composer-unsaved.js';
import { saveOperationInComposer } from './save-operation-in-composer.js';

/** An operation written in the connection is in no file: it can only be kept or let go of. */
const DISCARD_WRITTEN: UnsavedAsk = {
    words: (translate) => ({
        body: translate('connections:discardOperationBody'),
        discard: translate('connections:discardOperation'),
        title: translate('connections:discardOperationTitle'),
    }),
};

/** What to ask before the operation a connection holds goes; nothing when nothing is lost. */
export function operationAsk(connectionId: string): UnsavedAsk | null {
    const operation = operationComposerStore.getState().byConnection[connectionId];

    if (operation === undefined || !operationComposerUnsaved(connectionId)) {
        return null;
    }

    if (operation.resource === '') {
        return DISCARD_WRITTEN;
    }

    return namedAsk({ name: operation.name, resource: operation.resource }, () =>
        saveOperationInComposer(connectionId),
    );
}
