import type { InteropScope } from '@mandor/interop-core';
import { useEffect, type ReactNode } from 'react';

import { onExportRequested } from '../../lib/export-request.js';

type ExportRequestDoorProps = {
    onOpen: (collection?: string) => void;
    /** Which rings it answers: the other export of the app answers the rest. */
    scope: InteropScope;
};

/**
 * The door of an export: it has no button of its own, because a line of a row menu is the button.
 * It waits for that line to ring and opens the export on what the ring names.
 */
export function ExportRequestDoor({ onOpen, scope }: ExportRequestDoorProps): ReactNode {
    useEffect(
        () =>
            onExportRequested((request) => {
                if (request.scope === scope) {
                    onOpen('collection' in request ? request.collection : undefined);
                }
            }),
        [onOpen, scope],
    );

    return null;
}
